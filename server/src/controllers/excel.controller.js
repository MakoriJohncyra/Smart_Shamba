import {
  getFarmOverview,
  getAnimalPopulationReport,
  getMilkProductionReport,
  getFeedConsumptionReport,
  getHealthVaccinationReport,
} from "./reports.controller.js";

import { generateExcel } from "../services/excel.service.js";

const exportReport = (reportFunction, title) => {
  return async (req, res, next) => {
    try {
      let reportData;
      let reportStatus = 200;

      const mockRes = {
        status(statusCode) {
          reportStatus = statusCode;
          return this;
        },

        json(response) {
          reportData = response;
          return this;
        },
      };

      await reportFunction(req, mockRes, next);

      if (reportStatus >= 400) {
        return res.status(reportStatus).json(reportData);
      }

      if (!reportData) {
        return res.status(500).json({
          success: false,
          message: "No report data returned.",
        });
      }

      const data = reportData.data ?? reportData;

      await generateExcel(res, title, data);
    } catch (error) {
      next(error);
    }
  };
};

export const exportFarmOverviewExcel = exportReport(
  getFarmOverview,
  "Farm Overview Report"
);

export const exportAnimalPopulationExcel = exportReport(
  getAnimalPopulationReport,
  "Animal Population Report"
);

export const exportMilkProductionExcel = exportReport(
  getMilkProductionReport,
  "Milk Production Report"
);

export const exportFeedConsumptionExcel = exportReport(
  getFeedConsumptionReport,
  "Feed Consumption Report"
);

export const exportHealthVaccinationExcel = exportReport(
  getHealthVaccinationReport,
  "Health and Vaccination Report"
);