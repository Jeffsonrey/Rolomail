package com.rolomail.client;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Address geocoding adapter. Results are cached and requests are spaced for the public Nominatim service. */
@Component
public class NominatimGeocodingClient implements GeocodingClient {

    private static final Logger log = LoggerFactory.getLogger(NominatimGeocodingClient.class);
    private static final List<String> UNIT_LABELS = List.of("local", "suite", "bureau", "app.", "app");
    private final RestClient restClient;
    private final long minimumIntervalMillis;
    private final ConcurrentHashMap<String, Optional<Coordinates>> cache = new ConcurrentHashMap<>();
    private long lastRequestAtMillis;

    @Autowired
    public NominatimGeocodingClient(
            RestClient.Builder builder,
            @Value("${geocoding.nominatim-url:https://nominatim.openstreetmap.org}") String baseUrl,
            @Value("${geocoding.user-agent:RoloMail/1.0}") String userAgent,
            @Value("${geocoding.minimum-interval-millis:1000}") long minimumIntervalMillis) {
        this(builder.requestFactory(requestFactory()).baseUrl(baseUrl)
                .defaultHeader(HttpHeaders.USER_AGENT, userAgent).build(), minimumIntervalMillis);
    }

    NominatimGeocodingClient(RestClient restClient, long minimumIntervalMillis) {
        this.restClient = restClient;
        this.minimumIntervalMillis = minimumIntervalMillis;
    }

    private static SimpleClientHttpRequestFactory requestFactory() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(3));
        return factory;
    }

    @Override
    public Optional<Coordinates> findCoordinates(ContactInformation contactInformation) {
        String street = streetForLookup(contactInformation.getStreet());
        String query = java.util.stream.Stream.of(street, contactInformation.getCity(),
                        contactInformation.getProvince(), contactInformation.getPostalCode(), "Canada")
                .filter(part -> !part.isBlank()).collect(java.util.stream.Collectors.joining(", "));
        String cacheKey = query.toLowerCase(Locale.ROOT);
        Optional<Coordinates> cached = cache.get(cacheKey);
        if (cached != null) {
            return cached;
        }
        Optional<Coordinates> result = lookup(query);
        result.ifPresent(coordinates -> cache.putIfAbsent(cacheKey, result));
        return result;
    }

    // Check a fixed set of labels without regex backtracking; never change the saved address.
    private String streetForLookup(String street) {
        for (String label : UNIT_LABELS) {
            int start = lastUnitLabel(street, label);
            if (start <= 0 || !isAddressSeparator(street.charAt(start - 1))) {
                continue;
            }
            String unit = street.substring(start + label.length()).trim();
            if (unit.startsWith("#")) {
                unit = unit.substring(1).trim();
            }
            if (!isUnitNumber(unit)) {
                continue;
            }
            while (start > 0 && isAddressSeparator(street.charAt(start - 1))) {
                start--;
            }
            return street.substring(0, start).trim();
        }
        return street.trim();
    }

    private int lastUnitLabel(String street, String label) {
        for (int start = street.length() - label.length(); start > 0; start--) {
            if (street.regionMatches(true, start, label, 0, label.length())) {
                return start;
            }
        }
        return -1;
    }

    private boolean isAddressSeparator(char character) {
        return character == ',' || Character.isWhitespace(character);
    }

    private boolean isUnitNumber(String unit) {
        boolean hasDigit = false;
        for (int index = 0; index < unit.length(); index++) {
            char character = unit.charAt(index);
            if (Character.isDigit(character)) {
                hasDigit = true;
            } else if (!Character.isLetter(character) && character != '-') {
                return false;
            }
        }
        return hasDigit || (unit.length() == 1 && Character.isLetter(unit.charAt(0)));
    }

    private synchronized Optional<Coordinates> lookup(String query) {
        try {
            long elapsed = System.currentTimeMillis() - lastRequestAtMillis;
            if (lastRequestAtMillis != 0 && elapsed < minimumIntervalMillis) {
                Thread.sleep(minimumIntervalMillis - elapsed);
            }
            lastRequestAtMillis = System.currentTimeMillis();
            var results = restClient.get()
                    .uri(uriBuilder -> uriBuilder.path("/search")
                            .queryParam("q", "{address}")
                            .queryParam("format", "jsonv2")
                            .queryParam("limit", 1)
                            .build(query))
                    .retrieve()
                    .body(new org.springframework.core.ParameterizedTypeReference<List<NominatimResult>>() {});
            if (results == null || results.isEmpty() || results.getFirst() == null
                    || results.getFirst().lat() == null || results.getFirst().lon() == null) {
                return Optional.empty();
            }
            var latitude = new BigDecimal(results.getFirst().lat());
            var longitude = new BigDecimal(results.getFirst().lon());
            if (latitude.abs().compareTo(BigDecimal.valueOf(90)) > 0
                    || longitude.abs().compareTo(BigDecimal.valueOf(180)) > 0) {
                return Optional.empty();
            }
            return Optional.of(new Coordinates(latitude, longitude));
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            log.warn("Geocoding was interrupted; saving this client without coordinates.");
            return Optional.empty();
        } catch (RestClientException | NumberFormatException exception) {
            log.warn("Geocoding failed; saving this client without coordinates: {}", exception.getMessage());
            return Optional.empty();
        }
    }

    private record NominatimResult(String lat, String lon) {}
}
