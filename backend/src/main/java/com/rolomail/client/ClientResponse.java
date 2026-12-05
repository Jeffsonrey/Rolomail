package com.rolomail.client;

import java.math.BigDecimal;

public record ClientResponse(
        Long id,
        String companyName,
        String contactName,
        String email,
        String phoneNumber,
        String street,
        String city,
        String province,
        String postalCode,
        String description,
        PriceLevel priceLevel,
        BigDecimal approvedCredit,
        BigDecimal latitude,
        BigDecimal longitude,
        boolean geocodingWarning) {

    static ClientResponse from(Client client, boolean geocodingWarning) {
        var contact = client.getContactInformation();
        return new ClientResponse(client.getId(), client.getCompanyName(), client.getContactName(), contact.getEmail(),
                contact.getPhoneNumber(), contact.getStreet(), contact.getCity(), contact.getProvince(),
                contact.getPostalCode(), client.getDescription(), client.getPriceLevel(), client.getApprovedCredit(),
                contact.getLatitude(), contact.getLongitude(), geocodingWarning);
    }
}
