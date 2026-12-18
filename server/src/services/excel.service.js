import ExcelJS from "exceljs";

export const generateExcel = async (res, title, data) => {
  const workbook = new ExcelJS.Workbook();

  workbook.creator = "Smart Shamba";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Report");

  // Report title
  worksheet.mergeCells("A1:D1");

  const titleCell = worksheet.getCell("A1");
  titleCell.value = title;
  titleCell.font = {
    bold: true,
    size: 16,
  };
  titleCell.alignment = {
    horizontal: "center",
  };

  // Generation date
  worksheet.mergeCells("A2:D2");

  worksheet.getCell("A2").value =
    `Generated on: ${new Date().toLocaleString()}`;

  worksheet.getCell("A2").alignment = {
    horizontal: "center",
  };

  let currentRow = 4;

  const formatHeading = (value) =>
    value
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const addSection = (heading, rows) => {
    worksheet.mergeCells(
      currentRow,
      1,
      currentRow,
      Math.max(1, rows.length ? Object.keys(rows[0]).length : 1)
    );

    const headingCell = worksheet.getCell(currentRow, 1);
    headingCell.value = heading;
    headingCell.font = {
      bold: true,
      size: 12,
    };

    currentRow++;

    if (rows.length > 0) {
      const columns = Object.keys(rows[0]);

      const headerRow = worksheet.getRow(currentRow);

      columns.forEach((column, index) => {
        headerRow.getCell(index + 1).value = formatHeading(column);
        headerRow.getCell(index + 1).font = { bold: true };
      });

      currentRow++;

      rows.forEach((item) => {
        columns.forEach((column, index) => {
          const value = item[column];

          worksheet.getCell(currentRow, index + 1).value =
            value === null || value === undefined ? "" : value;
        });

        currentRow++;
      });
    } else {
      worksheet.getCell(currentRow, 1).value = "No records available.";
      currentRow++;
    }

    currentRow++;
  };

  Object.entries(data).forEach(([key, value]) => {
    const heading = formatHeading(key);

    if (Array.isArray(value)) {
      addSection(heading, value);
    } else if (value && typeof value === "object") {
      addSection(
        heading,
        Object.entries(value).map(([itemKey, itemValue]) => ({
          metric: formatHeading(itemKey),
          value: itemValue,
        }))
      );
    } else {
      addSection(heading, [{ value }]);
    }
  });

  // Automatic column widths
  worksheet.columns.forEach((column) => {
    let maxLength = 12;

    column.eachCell({ includeEmpty: true }, (cell) => {
      const length = String(cell.value ?? "").length;

      if (length > maxLength) {
        maxLength = length;
      }
    });

    column.width = Math.min(maxLength + 3, 35);
  });

  // Freeze rows above report data
  worksheet.views = [{ state: "frozen", ySplit: 3 }];

  // Download headers
  const filename = `${title
    .toLowerCase()
    .replace(/\s+/g, "-")}.xlsx`;

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );

  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"`
  );

  await workbook.xlsx.write(res);
  res.end();
};