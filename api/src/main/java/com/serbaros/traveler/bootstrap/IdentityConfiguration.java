package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.audit.infrastructure.persistence.JooqSecurityAudit;
import com.serbaros.traveler.identity.application.AccountDirectory;
import com.serbaros.traveler.identity.application.AuthenticateSession;
import com.serbaros.traveler.identity.application.CloseSessions;
import com.serbaros.traveler.identity.application.CompleteLogin;
import com.serbaros.traveler.identity.application.Profile;
import com.serbaros.traveler.identity.application.StartLogin;
import com.serbaros.traveler.identity.application.port.IdentityVerifier;
import com.serbaros.traveler.identity.application.port.LoginAttempts;
import com.serbaros.traveler.identity.application.port.SecurityEvents;
import com.serbaros.traveler.identity.application.port.SessionStore;
import com.serbaros.traveler.identity.application.port.UserAccounts;
import com.serbaros.traveler.identity.infrastructure.AuditedSecurityEvents;
import com.serbaros.traveler.identity.infrastructure.logto.LogtoIdentityVerifier;
import com.serbaros.traveler.identity.infrastructure.persistence.JooqLoginAttempts;
import com.serbaros.traveler.identity.infrastructure.persistence.JooqSessionStore;
import com.serbaros.traveler.identity.infrastructure.persistence.JooqUserAccounts;
import com.serbaros.traveler.platform.application.DeniedAccess;
import com.serbaros.traveler.platform.infrastructure.AuditedDeniedAccess;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import java.time.InstantSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** Los repositorios van en {@code @Import}: así Spring les da jOOQ y {@code bootstrap} no lo conoce (BR-2). */
@Configuration(proxyBeanMethods = false)
@Import({JooqLoginAttempts.class, JooqSecurityAudit.class, JooqSessionStore.class, JooqUserAccounts.class})
class IdentityConfiguration {

  @Bean
  InstantSource clock() {
    return InstantSource.system();
  }

  @Bean
  SecurityEvents securityEvents(SecurityAudit audit) {
    return new AuditedSecurityEvents(audit);
  }

  @Bean
  IdentityVerifier identityVerifier(TravelerProperties properties) {
    var oidc = properties.oidc();
    return new LogtoIdentityVerifier(
        oidc.issuer(), oidc.clientId(), oidc.clientSecret(), properties.publicUrl());
  }

  @Bean
  StartLogin startLogin(LoginAttempts attempts, SessionStore sessions, IdentityVerifier identities,
      InstantSource clock) {
    return new StartLogin(attempts, sessions, identities, clock);
  }

  @Bean
  CompleteLogin completeLogin(LoginAttempts attempts, SessionStore sessions, UserAccounts accounts,
      IdentityVerifier identities, SecurityEvents events, TransactionRunner transactions, InstantSource clock) {
    return new CompleteLogin(attempts, sessions, accounts, identities, events, transactions, clock);
  }

  @Bean
  AuthenticateSession authenticateSession(SessionStore sessions, InstantSource clock) {
    return new AuthenticateSession(sessions, clock);
  }

  @Bean
  CloseSessions closeSessions(SessionStore sessions, IdentityVerifier identities, SecurityEvents events,
      TransactionRunner transactions, InstantSource clock) {
    return new CloseSessions(sessions, identities, events, transactions, clock);
  }

  @Bean
  AccountDirectory accountDirectory(UserAccounts accounts) {
    return new AccountDirectory(accounts);
  }

  @Bean
  DeniedAccess deniedAccess(SecurityAudit audit) {
    return new AuditedDeniedAccess(audit);
  }

  @Bean
  Profile profile(UserAccounts accounts, TransactionRunner transactions, InstantSource clock) {
    return new Profile(accounts, transactions, clock);
  }
}
