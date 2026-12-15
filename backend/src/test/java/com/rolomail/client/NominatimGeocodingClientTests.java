package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.net.SocketTimeoutException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class NominatimGeocodingClientTests {

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "123 Main | 123 Main, Canada",
            "123 Main, Montréal | 123 Main, Montréal, Canada",
            "123 Main, Montréal, h1a-1a1 | 123 Main, Montréal, H1A 1A1, Canada",
            "123 Main, local 71, Montréal, qc H1A1A1 | 123 Main, Montréal, QC, H1A 1A1, Canada"
    })
    void buildsGuestQueryWithOnlyTheAddressPartsProvided(String address, String expected) {
        var builder = RestClient.builder();
        var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(request -> assertThat(URLDecoder.decode(request.getURI().getRawQuery(), StandardCharsets.UTF_8))
                        .isEqualTo("q=" + expected + "&format=jsonv2&limit=1"))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        assertThat(geocoder(builder).lookupAddress(address)).isEmpty();
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "null", "[null]", "[{}]", "[{\"lat\":\"45\"}]",
            "[{\"lat\":\"invalid\",\"lon\":\"-73\"}]",
            "[{\"lat\":\"-91\",\"lon\":\"-73\"}]", "[{\"lat\":\"45\",\"lon\":\"181\"}]"})
    void unusableProviderResultsAllowRetry(String response) {
        var builder = RestClient.builder();
        var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/search?")))
                .andRespond(withSuccess(response, MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/search?")))
                .andRespond(withSuccess("[{\"lat\":\"45.5\",\"lon\":\"-73.5\"}]", MediaType.APPLICATION_JSON));
        var client = geocoder(builder);

        assertThat(client.lookupAddress("123 Main")).isEmpty();
        assertThat(client.lookupAddress("123 Main")).isPresent();
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {", local 71", ", suite 71", ", bureau 71", ", app. 71", " local 71",
            ", LOCAL 71", ", suite #71", ",app.71", ", app 71B", ", bureau B-71", ", suite B",
            ", SuItE 007", ", bureau -71", ", local 7-1"})
    void omitsUnitFromLookupAndCacheKeyWithoutChangingTheAddress(String unit) {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        String street = "825 rue Saint-Laurent Ouest";
        server.expect(request -> assertThat(URLDecoder.decode(request.getURI().getRawQuery(), StandardCharsets.UTF_8))
                        .isEqualTo("q=" + street + ", Longueuil, QC, J4K 2V1, Canada&format=jsonv2&limit=1"))
                .andRespond(withSuccess("[{\"lat\":\"45.5\",\"lon\":\"-73.5\"}]", MediaType.APPLICATION_JSON));
        var client = geocoder(builder);
        var contact = address(street + unit);

        assertThat(client.findCoordinates(contact)).isPresent();
        assertThat(contact.getStreet()).isEqualTo(street + unit);
        assertThat(client.findCoordinates(address(street))).isPresent();
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {"100 Main Street", "100 rue du Bureau", "100 Bureau Road", "100 Suite Avenue",
            "100 Main Street, suite", "100 Main Street, suite #", "100 Main Street, bureau --",
            "100 Main Street, local North", "100 Localsuite 71", "100 Main Street, suite 71 extra"})
    void preservesStreetsWithoutATrailingUnit(String street) {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(request -> assertThat(URLDecoder.decode(request.getURI().getRawQuery(), StandardCharsets.UTF_8))
                        .startsWith("q=" + street + ", Longueuil"))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        geocoder(builder).findCoordinates(address(street));

        server.verify();
    }

    @Test
    void preservesALongUnmatchedUnitWithoutRegexBacktracking() {
        String street = "100 Main Street, suite " + "A".repeat(2000);
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(request -> assertThat(URLDecoder.decode(request.getURI().getRawQuery(), StandardCharsets.UTF_8))
                        .startsWith("q=" + street + ", Longueuil"))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        assertThat(geocoder(builder).findCoordinates(address(street))).isEmpty();

        server.verify();
    }

    @Test
    void retriesAnUnmatchedAddressInsteadOfCachingTheMiss() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/search?")))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/search?")))
                .andRespond(withSuccess("[{\"lat\":\"45.5\",\"lon\":\"-73.5\"}]", MediaType.APPLICATION_JSON));
        var client = geocoder(builder);
        var contact = address("825 rue Saint-Laurent Ouest, local 71");

        assertThat(client.findCoordinates(contact)).isEmpty();
        assertThat(client.findCoordinates(contact)).isPresent();
        server.verify();
    }

    @Test
    void retriesGuestAddressAfterOutageAndNoMatch() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/search?"))).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        server.expect(requestTo(containsString("/search?"))).andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        server.expect(request -> assertThat(URLDecoder.decode(request.getURI().getRawQuery(), StandardCharsets.UTF_8))
                .contains("825 rue Saint-Laurent Ouest, Montréal, QC, H1A 1A1, Canada").doesNotContain("local 71"))
                .andRespond(withSuccess("[{\"lat\":\"45.5\",\"lon\":\"-73.5\"}]", MediaType.APPLICATION_JSON));
        var client = geocoder(builder);
        String address = "825 rue Saint-Laurent Ouest, local 71, Montréal, qc h1a1a1";
        assertThat(client.lookupAddress(address)).isEmpty();
        assertThat(client.lookupAddress(address)).isEmpty();
        assertThat(client.lookupAddress(address)).isPresent();
        server.verify();
    }

    @Test
    void looksUpAddressAndCachesSuccessfulCoordinates() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/search?")))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("User-Agent", "RoloMail-test/1.0"))
                .andRespond(withSuccess("[{\"lat\":\"45.500000\",\"lon\":\"-73.500000\"}]", MediaType.APPLICATION_JSON));
        var client = geocoder(builder);
        var address = address("100 Main Street");

        Optional<Coordinates> result = client.findCoordinates(address);
        Optional<Coordinates> cachedResult = client.findCoordinates(address);

        assertThat(result).contains(new Coordinates(new java.math.BigDecimal("45.500000"),
                new java.math.BigDecimal("-73.500000")));
        assertThat(cachedResult).isEqualTo(result);
        server.verify();
    }

    @Test
    void returnsEmptyWhenNoAddressMatches() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/search?")))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        var client = geocoder(builder);

        assertThat(client.findCoordinates(address("Unknown Road"))).isEmpty();
        server.verify();
    }

    @Test
    void returnsEmptyWhenTheGeocodingProviderIsUnavailable() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/search?")))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        var client = geocoder(builder);

        assertThat(client.findCoordinates(address("100 Main Street"))).isEmpty();
        server.verify();
    }

    @Test
    void returnsEmptyWhenTheGeocodingProviderTimesOut() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/search?")))
                .andRespond(withException(new SocketTimeoutException("Read timed out")));

        assertThat(geocoder(builder).findCoordinates(address("100 Main Street"))).isEmpty();
        server.verify();
    }

    private NominatimGeocodingClient geocoder(RestClient.Builder builder) {
        RestClient restClient = builder.baseUrl("https://nominatim.example")
                .defaultHeader("User-Agent", "RoloMail-test/1.0").build();
        return new NominatimGeocodingClient(restClient, 0);
    }

    private ContactInformation address(String street) {
        return new ContactInformation("contact@example.ca", "450-555-0100", street,
                "Longueuil", "QC", "J4K 2V1", null, null);
    }
}
