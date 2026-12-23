package com.serbaros.traveler.trips.domain;

import java.util.UUID;

/** El acceso de quien consulta. @param memberId su ficha vinculada, o {@code null} */
public record MyAccess(String role, UUID memberId) {}
