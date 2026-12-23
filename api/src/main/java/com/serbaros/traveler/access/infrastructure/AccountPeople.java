package com.serbaros.traveler.access.infrastructure;

import com.serbaros.traveler.access.application.port.People;
import com.serbaros.traveler.identity.application.AccountDirectory;
import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** Las cuentas son de {@code identity}. */
public class AccountPeople implements People {

  private final AccountDirectory accounts;

  public AccountPeople(AccountDirectory accounts) {
    this.accounts = accounts;
  }

  @Override
  public Map<UUID, Person> find(Collection<UUID> userIds) {
    return accounts.find(userIds).stream().collect(Collectors.toMap(AccountDirectory.Account::id,
        account -> new Person(account.displayName(), account.verifiedEmail())));
  }
}
