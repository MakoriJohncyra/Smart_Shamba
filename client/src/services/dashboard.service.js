import api from "./api";

export const getDashboardData = async () => {
  const [
    farmResponse,
    animalsResponse,
    milkSummaryResponse,
    milkAnalyticsResponse,
    feedSummaryResponse,
  ] = await Promise.all([
    api.get("/farms"),
    api.get("/animals"),
    api.get("/milk/summary"),
    api.get("/milk/analytics"),
    api.get("/feed/summary"),
  ]);

  return {
    farm: farmResponse.data.farms?.[0] || null,

    animals: animalsResponse.data.animals || [],

    milkSummary: milkSummaryResponse.data.summary || {},

    milkProduction: milkSummaryResponse.data.daily_production || [],

    milkAnalytics: milkAnalyticsResponse.data.analytics || {},

    milkTrend: milkAnalyticsResponse.data.daily_production_trend || [],

    topProducingAnimals: milkAnalyticsResponse.data.top_producing_animals || [],

    productionBySession: milkAnalyticsResponse.data.production_by_session || [],

    feedSummary: feedSummaryResponse.data.summary || {},

    feedByType: feedSummaryResponse.data.consumption_by_feed_type || [],
  };

};

