package com.rolomail.client;

/** Self-service data only. Versions protect forms left open during another person's edit. */
public record CompanyContactResponse(Long id, String version, String companyName, String contactName,
        String email, String phoneNumber, String street, String city, String province, String postalCode,
        boolean geocodingWarning) {
    static CompanyContactResponse from(Client client) {
        var contact = client.getContactInformation();
        return new CompanyContactResponse(client.getId(), client.getContactVersion(), client.getCompanyName(),
                client.getContactName(), contact.getEmail(), contact.getPhoneNumber(), contact.getStreet(),
                contact.getCity(), contact.getProvince(), contact.getPostalCode(),
                contact.getLatitude() == null || contact.getLongitude() == null);
    }
}
