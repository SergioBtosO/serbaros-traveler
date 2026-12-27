package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.platform.application.TrafficWatch;
import com.serbaros.traveler.platform.infrastructure.TrafficAlerts;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
class AlertsConfiguration {

  @Bean
  TrafficWatch trafficWatch(TravelerProperties properties) {
    return new TrafficWatch(properties.alerts().refusals());
  }

  @Bean
  TrafficAlerts trafficAlerts(TrafficWatch traffic, TravelerProperties properties) {
    var alerts = properties.alerts();
    return new TrafficAlerts(traffic, alerts.errors(), alerts.pingUrl());
  }
}
