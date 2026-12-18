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

      // Capture the JSON response produced by the report controller
      const mockRes = {
        status() {
          return this;
        },
        json(response) {
          reportData = response;
          return this;
        },
      };

      await reportFunction(req, mockRes, next);

      if (!reportData || !reportData.success) {
        return res.status(500).json({
          success: false,
          message: "Unable to generate report.",
        });
      }

      generatePDF(res, title, reportData.data);
    } catch (error) {
      next(error);
    }
  };
};

export const exportFarmOverviewPDF = exportReport(
  getFarmOverview,
  "Farm Overview Report"
);

export const exportAnimalPopulationPDF = exportReport(
  getAnimalPopulationReport,
  "Animal Population Report"
);

export const exportMilkProductionPDF = exportReport(
  getMilkProductionReport,
  "Milk Production Report"
);

export const exportFeedConsumptionPDF = exportReport(
  getFeedConsumptionReport,
  "Feed Consumption Report"
);

export const exportHealthVaccinationPDF = exportReport(
  getHealthVaccinationReport,
  "Health and Vaccination Report"
);