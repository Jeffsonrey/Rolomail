package com.rolomail.client;

import java.util.Optional;

public interface GeocodingClient {
    Optional<Coordinates> findCoordinates(ContactInformation contactInformation);
}
