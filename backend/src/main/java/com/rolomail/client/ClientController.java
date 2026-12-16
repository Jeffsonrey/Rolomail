package com.rolomail.client;

import com.rolomail.account.CompanyPerson;
import com.rolomail.account.SignedInAccount;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/clients")
@PreAuthorize("hasRole('SALES_REPRESENTATIVE')")
public class ClientController {

    private final ClientService clientService;
    private final ClientPricingService pricing;

    public ClientController(ClientService clientService, ClientPricingService pricing) {
        this.clientService = clientService;
        this.pricing = pricing;
    }

    @GetMapping
    public List<ClientResponse> search(@RequestParam(defaultValue = "") String search) {
        return clientService.search(search);
    }

    @GetMapping("/me/contact")
    @PreAuthorize("hasRole('BUSINESS_CLIENT')")
    public CompanyContactResponse ownContact(@AuthenticationPrincipal SignedInAccount account) {
        return clientService.getOwnContact(account);
    }

    @PutMapping("/me/contact")
    @PreAuthorize("hasRole('BUSINESS_CLIENT')")
    public CompanyContactResponse updateOwnContact(@AuthenticationPrincipal SignedInAccount account,
                                          @Valid @RequestBody CompanyContactRequest request) {
        return clientService.updateOwnContact(account, request);
    }

    @GetMapping("/{id}")
    public ClientDetailResponse get(@PathVariable Long id) {
        return clientService.get(id);
    }

    @GetMapping("/{id}/users")
    public List<CompanyPerson> listCompanyPeople(@PathVariable Long id) {
        return clientService.listCompanyPeople(id);
    }

    @PostMapping
    public ResponseEntity<ClientResponse> create(@Valid @RequestBody ClientRequest request) {
        ClientResponse response = clientService.create(request);
        return ResponseEntity.created(URI.create("/api/clients/" + response.id())).body(response);
    }

    @PutMapping("/{id}")
    public ClientResponse update(@PathVariable Long id, @Valid @RequestBody ClientRequest request) {
        return clientService.update(id, request);
    }

    @PutMapping("/{id}/price-level")
    public ClientResponse updatePriceLevel(@PathVariable Long id, @Valid @RequestBody PriceLevelRequest request) {
        return pricing.updatePriceLevel(id, request);
    }

    @GetMapping("/{id}/negotiated-prices")
    public List<NegotiatedPricesRequest.Price> getNegotiatedPrices(@PathVariable Long id) {
        return pricing.getNegotiatedPrices(id);
    }

    @PutMapping("/{id}/negotiated-prices")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateNegotiatedPrices(@PathVariable Long id, @Valid @RequestBody NegotiatedPricesRequest request) {
        pricing.replaceNegotiatedPrices(id, request.prices());
    }
}
