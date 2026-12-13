package com.rolomail.client;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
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
    // Strip a trailing unit only from the lookup; keep the client's original street intact.
    private static final Pattern UNIT_SUFFIX = Pattern.compile(
            "[\\s,]+(?:local|suite|bureau|app\\.?)\\s*#?\\s*"
                    + "(?:[\\p{L}\\p{N}-]*\\p{N}[\\p{L}\\p{N}-]*|\\p{L})\\s*$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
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
        String street = UNIT_SUFFIX.matcher(contactInformation.getStreet()).replaceFirst("").trim();
        String query = String.join(", ", street, contactInformation.getCity(),
                contactInformation.getProvince(), contactInformation.getPostalCode(), "Canada");
        String cacheKey = query.toLowerCase(Locale.ROOT);
        Optional<Coordinates> cached = cache.get(cacheKey);
        if (cached != null) {
            return cached;
        }
        Optional<Coordinates> result = lookup(query);
        result.ifPresent(coordinates -> cache.putIfAbsent(cacheKey, result));
        return result;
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
                            .queryParam("q", query)
                            .queryParam("format", "jsonv2")
                            .queryParam("limit", 1)
                            .build())
                    .retrieve()
                    .body(new org.springframework.core.ParameterizedTypeReference<List<NominatimResult>>() {});
            if (results == null || results.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(new Coordinates(new BigDecimal(results.getFirst().lat()),
                    new BigDecimal(results.getFirst().lon())));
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
