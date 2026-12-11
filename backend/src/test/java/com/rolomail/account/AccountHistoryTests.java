package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.rolomail.account.AccountDetails.Change;
import com.rolomail.audit.AuditEntry;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** ROL-49: the audit details of an account become changes the screen can translate, new (JSON) and old (text). */
class AccountHistoryTests {

    @Test
    void readsTheRoleAndCompanyOfANewAccount() {
        assertThat(AccountHistory.parse("ACCOUNT_CREATED", "role=BUSINESS_CLIENT, clientId=3")).containsExactly(
                new Change("role", null, "BUSINESS_CLIENT"),
                new Change("clientId", null, "3"));
        assertThat(AccountHistory.parse("ACCOUNT_CREATED", "role=ADMINISTRATOR"))
                .containsExactly(new Change("role", null, "ADMINISTRATOR"));
    }

    @Test
    void readsEachPartOfAnUpdate() {
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED",
                "name: Marc Tremblay -> Marc Roy, role: SALES_REPRESENTATIVE -> BUSINESS_CLIENT, clientId: null -> 4"))
                .containsExactly(
                        new Change("name", "Marc Tremblay", "Marc Roy"),
                        new Change("role", "SALES_REPRESENTATIVE", "BUSINESS_CLIENT"),
                        new Change("clientId", null, "4"));
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "clientId: 4 -> null"))
                .containsExactly(new Change("clientId", "4", null));
    }

    @Test
    void keepsANameWithACommaInOnePiece() {
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "name: Roy, Marc -> Roy, Marc-André"))
                .containsExactly(new Change("name", "Roy, Marc", "Roy, Marc-André"));
    }

    @Test
    void writesNewLinesAsJsonAndReadsThemBack() {
        var changes = List.of(
                new Change("name", "Marc", "Marc, role: ADMINISTRATOR -> BUSINESS_CLIENT"),
                new Change("clientId", null, "4"));

        var details = AccountHistory.write(changes);

        assertThat(details).isEqualTo("""
                [{"field":"name","from":"Marc","to":"Marc, role: ADMINISTRATOR -> BUSINESS_CLIENT"},\
                {"field":"clientId","from":null,"to":"4"}]""");
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", details)).isEqualTo(changes);
        assertThat(AccountHistory.parse("ACCOUNT_CREATED", details)).isEqualTo(changes);
    }

    // Review of #15: a name holding ", role: X -> Y" must never show a role change.
    @Test
    void aNameThatLooksLikeAnotherChangeIsOnlyANameChange() {
        var details = AccountHistory.write(List.of(new Change("name", "Marc", "Marc, role: ADMINISTRATOR -> BUSINESS_CLIENT")));

        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", details)).singleElement()
                .extracting(Change::field).isEqualTo("name");
    }

    @Test
    void givesNoChangesForJsonItCannotTrust() {
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "[not json")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "[{\"field\":\"colour\",\"from\":\"red\",\"to\":\"blue\"}]")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "[{\"field\":\"role\",\"from\":null,\"to\":\"OWNER\"}]")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "[{\"field\":\"clientId\",\"from\":null,\"to\":\"abc\"}]")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "[null]")).isEmpty();
    }

    @Test
    void givesNoChangesForStatusLinesAndUnknownShapes() {
        assertThat(AccountHistory.parse("ACCOUNT_DEACTIVATED", null)).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "something else")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "colour: red -> blue")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_CREATED", "role=SALES_REPRESENTATIVE, clientId=abc")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_REACTIVATED", "role=ADMINISTRATOR")).isEmpty();
        assertThat(AccountHistory.parse("ACCOUNT_UPDATED", "role: ADMINISTRATOR -> OWNER")).isEmpty();
    }

    @Test
    void namesTheCompaniesWithOneLookupAndMarksAMissingOne() {
        var lookups = new ArrayList<Set<Long>>();
        var lines = AccountHistory.lines(List.of(
                entry("ACCOUNT_CREATED", "role=BUSINESS_CLIENT, clientId=3"),
                entry("ACCOUNT_UPDATED", "clientId: 3 -> 9"),
                entry("ACCOUNT_DEACTIVATED", null),
                entry("ACCOUNT_UPDATED", "broken")), ids -> {
                    lookups.add(ids);
                    return Map.of(3L, "Acme Construction");
                });

        assertThat(lookups).containsExactly(Set.of(3L, 9L));
        assertThat(lines.get(0).changes()).containsExactly(
                new Change("role", null, "BUSINESS_CLIENT"),
                new Change("company", null, "Acme Construction"));
        assertThat(lines.get(1).changes()).containsExactly(new Change("company", "Acme Construction", "#9"));
        assertThat(lines.get(2).changes()).isEmpty();
        assertThat(lines.get(3).changes()).isEmpty();
        assertThat(lines.get(3).details()).isEqualTo("broken");
        assertThat(lines.get(1).actorEmail()).isEqualTo("admin@rolomail.test");
    }

    @Test
    void doesNotLookUpCompaniesWhenNoLineHasOne() {
        var lines = AccountHistory.lines(List.of(entry("ACCOUNT_UPDATED", "name: A -> B")), ids -> {
            throw new AssertionError("no lookup expected");
        });

        assertThat(lines).singleElement().satisfies(line -> assertThat(line.changes())
                .containsExactly(new Change("name", "A", "B")));
    }

    private static AuditEntry entry(String action, String details) {
        var entry = mock(AuditEntry.class);
        when(entry.getActorEmail()).thenReturn("admin@rolomail.test");
        when(entry.getAction()).thenReturn(action);
        when(entry.getDetails()).thenReturn(details);
        return entry;
    }
}
