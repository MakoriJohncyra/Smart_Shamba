import PDFDocument from "pdfkit";

export const generatePDF = (res, title, data) => {
  const doc = new PDFDocument({
    size: "A4",
    margin: 50,
    bufferPages: true,
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${title.toLowerCase().replace(/\s+/g, "-")}.pdf"`
  );

  doc.pipe(res);

  // Document title
  doc
    .fontSize(20)
    .font("Helvetica-Bold")
    .text(title, { align: "center" });

  doc.moveDown();

  // Generation date
  doc
    .fontSize(10)
    .font("Helvetica")
    .text(`Generated on: ${new Date().toLocaleString()}`);

  doc.moveDown(2);

  // Report data
  doc.fontSize(11);

  const addValue = (key, value) => {
    doc
      .font("Helvetica-Bold")
      .text(`${key}: `, { continued: true });

    doc
      .font("Helvetica")
      .text(value === null || value === undefined ? "N/A" : String(value));

    doc.moveDown(0.5);
  };

  const renderObject = (object, heading) => {
    doc
      .fontSize(14)
      .font("Helvetica-Bold")
      .text(heading);

    doc.moveDown(0.5);
    doc.fontSize(11);

    Object.entries(object).forEach(([key, value]) => {
      addValue(
        key.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()),
        value
      );
    });

    doc.moveDown();
  };

  Object.entries(data).forEach(([key, value]) => {
    const heading = key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());

    if (Array.isArray(value)) {
      doc.fontSize(14).font("Helvetica-Bold").text(heading);
      doc.moveDown(0.5);

      value.forEach((item, index) => {
        doc.fontSize(11).font("Helvetica-Bold").text(`Record ${index + 1}`);

        Object.entries(item).forEach(([itemKey, itemValue]) => {
          addValue(
            itemKey.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()),
            itemValue
          );
        });

        doc.moveDown();
      });
    } else if (value && typeof value === "object") {
      renderObject(value, heading);
    } else {
      addValue(heading, value);
    }
  });

  // Page numbers
  const range = doc.bufferedPageRange();

  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);

    doc
      .fontSize(9)
      .font("Helvetica")
      .text(
        `Smart Shamba | Page ${i + 1}`,
        50,
        doc.page.height - 35,
        { align: "center", width: doc.page.width - 100 }
      );
  }

  doc.end();
};