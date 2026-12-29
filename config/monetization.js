/* PCMC Compass — optional Plus add-on (placeholder config).
   Core data, exam dates, filters and comparisons stay free forever.
   Fill these placeholders before enabling real payments. */

export const MONETIZATION = {
  productName: "PCMC Compass Plus",
  priceInr: 149,
  priceLabel: "₹149 one-time (placeholder)",
  upiId: "YOUR_UPI_ID_HERE",
  whatsappNumber: "YOUR_WHATSAPP_NUMBER_HERE",
  checkoutEnabled: false,
  freeForever: [
    "All exam dates and status",
    "All college data and filters",
    "Compare up to 3 colleges",
    "Save and sync your shortlist",
    "Official PM-Vidyalaxmi finance hub",
  ],
  features: [
    {
      id: "whatsapp-alerts",
      title: "WhatsApp Deadline Alerts",
      text: "Get a WhatsApp message 7 days and 2 days before a saved exam's last date. No spam.",
    },
    {
      id: "pdf-roadmap",
      title: "Personalized PDF Admission Roadmap",
      text: "A PDF with your shortlist, exam calendar and a step-by-step Choice-Filling Checklist.",
    },
  ],
};
