package com.serbaros.archfixture.alpha.infrastructure.persistence;

/** Incumple BR-2 y BR-3: la tabla es de beta, y Keys las alcanza todas. */
public class ForeignTable {
  com.serbaros.archfixturedb.tables.BigThing table;
  com.serbaros.archfixturedb.tables.records.BigThingRecord[] rows;
  com.serbaros.archfixturedb.Keys keys;
}
