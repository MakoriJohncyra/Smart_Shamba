import {
  getFarmOverview,
  getAnimalPopulationReport,
  getMilkProductionReport,
  getFeedConsumptionReport,
  getHealthVaccinationReport,
} from "./reports.controller.js";

import { generatePDF } from "../services/pdf.service.js";

const exportReport = (reportFunction, title) => {
  return async (req, res, next) => {
    try {
      let reportData;
      let statusCode = 200;

      const mockRes = {
        status(code) {
          statusCode = code;
          return this;
        },

        json(response) {
          reportData = response;
          return this;
        },
      };

      await reportFunction(req, mockRes, next);

      // Handle errors returned by the report controller
      if (statusCode >= 400) {
        return res.status(statusCode).json(reportData);
      }

      // Ensure report data was generated
      if (!reportData) {
        return res.status(500).json({
          success: false,
          message: "No report data returned.",
        });
      }

      // Support both response structures:
      // { success: true, data: {...} }
      // { farm_overview: [...] }
      const data = reportData.data ?? reportData;

      generatePDF(res, title, data);
    } catch (error) {
      next(error);
    }
  };
};

export const exportFarmOverviewPDF = exportReport(
  getFarmOverview,
  "Farm Overview Report",
);

export const exportAnimalPopulationPDF = exportReport(
  getAnimalPopulationReport,
  "Animal Population Report",
);

export const exportMilkProductionPDF = exportReport(
  getMilkProductionReport,
  "Milk Production Report",
);

export const exportFeedConsumptionPDF = exportReport(
  getFeedConsumptionReport,
  "Feed Consumption Report",
);

export const exportHealthVaccinationPDF = exportReport(
  getHealthVaccinationReport,
  "Health and Vaccination Report",
);
