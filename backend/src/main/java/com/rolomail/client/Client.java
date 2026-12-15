package com.rolomail.client;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;

@Entity
@Table(name = "client")
public class Client {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private long version;

    @Column(name = "company_name", nullable = false, length = 150)
    private String companyName;

    @Column(name = "contact_name", nullable = false, length = 150)
    private String contactName;

    @Column(columnDefinition = "text")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "price_level", nullable = false, length = 12)
    private PriceLevel priceLevel = PriceLevel.STANDARD;

    @Column(name = "approved_credit", precision = 10, scale = 2)
    private BigDecimal approvedCredit;

    @OneToOne(mappedBy = "client", cascade = CascadeType.ALL, orphanRemoval = true, optional = false)
    private ContactInformation contactInformation;

    protected Client() {}

    public Client(String companyName, String contactName, String description, BigDecimal approvedCredit,
                  ContactInformation contactInformation) {
        this.companyName = companyName;
        this.contactName = contactName;
        this.description = description;
        this.approvedCredit = approvedCredit;
        setContactInformation(contactInformation);
    }

    public void update(String companyName, String contactName, String description, BigDecimal approvedCredit,
                       ContactInformation contactInformation) {
        this.companyName = companyName;
        this.contactName = contactName;
        this.description = description;
        this.approvedCredit = approvedCredit == null && priceLevel == PriceLevel.NEGOTIATED
                ? new BigDecimal("0.00") : approvedCredit;
        setContactInformation(contactInformation);
    }

    private void setContactInformation(ContactInformation contactInformation) {
        this.contactInformation = contactInformation;
        contactInformation.setClient(this);
    }

    void updatePricing(PriceLevel priceLevel, BigDecimal approvedCredit) {
        this.priceLevel = priceLevel;
        if (approvedCredit != null) {
            this.approvedCredit = approvedCredit;
        } else if (priceLevel == PriceLevel.NEGOTIATED && this.approvedCredit == null) {
            this.approvedCredit = new BigDecimal("0.00");
        }
    }

    public Long getId() { return id; }
    public String getCompanyName() { return companyName; }
    public String getContactName() { return contactName; }
    public String getDescription() { return description; }
    public PriceLevel getPriceLevel() { return priceLevel; }
    public BigDecimal getApprovedCredit() { return approvedCredit; }
    public ContactInformation getContactInformation() { return contactInformation; }

    public String getContactVersion() { return version + ":" + contactInformation.getVersion(); }
}
