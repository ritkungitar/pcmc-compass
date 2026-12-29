/* PCMC Compass — optional Plus add-on (placeholder config).
   Core data, exam dates, filters and comparisons stay free forever.
   Fill these placeholders before enabling real payments. */

export const MONETIZATION = {
  productName: "PCMC Compass Plus",
  priceInr: 149,
  priceLabel: "₹99 / ₹149 one-time (placeholder)",
  upiId: "YOUR_UPI_ID_HERE",
  whatsappNumber: "YOUR_WHATSAPP_NUMBER_HERE",
  checkoutEnabled: false,
  freeForever: [
    "All-India college directory",
    "Budget, category and TFW filters",
    "Side-by-side compare (up to 3 colleges)",
    "Hindi UI",
    "Exam dates and status",
    "PM-Vidyalaxmi and scholarship links",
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
    {
      id: "priority-updates",
      title: "Priority Exam-Date Update Notifications",
      text: "Be first to know when an official exam date or last date changes.",
    },
  ],
};
