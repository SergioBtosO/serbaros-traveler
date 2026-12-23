package com.serbaros.archfixture.alpha.infrastructure;

/** Incumple BR-2: jOOQ y sus clases generadas, fuera de persistence. */
public class JooqOutsidePersistence {
  org.jooq.DSLContext database;
  com.serbaros.archfixturedb.tables.BigThing table;
}
