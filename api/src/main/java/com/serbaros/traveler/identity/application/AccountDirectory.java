package com.serbaros.traveler.identity.application;

import com.serbaros.traveler.identity.application.port.UserAccounts;
import com.serbaros.traveler.identity.domain.UserAccount;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Nombre y correo verificado de unas cuentas, para otros módulos. Quien lo usa decide quién puede ver el
 * correo ({@code D-99}). Las cuentas que no existen no salen.
 */
public final class AccountDirectory {

  public record Account(UUID id, String displayName, String verifiedEmail) {}

  private final UserAccounts accounts;

  public AccountDirectory(UserAccounts accounts) {
    this.accounts = accounts;
  }

  public List<Account> find(Collection<UUID> userIds) {
    return accounts.findAll(userIds).stream().map(AccountDirectory::toAccount).toList();
  }

  private static Account toAccount(UserAccount account) {
    return new Account(account.id(), account.displayName(), account.email());
  }
}
