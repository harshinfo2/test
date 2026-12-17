export type GuestLocale = "en" | "hi";

export interface GuestMessages {
  langToggleLabel: string;
  loadingMenu: string;
  invalidQrTitle: string;
  invalidQrBody: string;
  tableOffTitle: string;
  tableOffBody: string;
  subscriptionUnavailableTitle: string;
  subscriptionUnavailableBody: string;
  orderingPausedBanner: string;
  vegOnly: string;
  allItems: string;
  veg: string;
  nonVeg: string;
  spice: {
    none: string;
    mild: string;
    medium: string;
    hot: string;
  };
  allergensPrefix: string;
  prepMinsSuffix: string;
  add: string;
  soldOut: string;
  addonsHeading: string;
  itemNotesLabel: string;
  itemNotesPlaceholder: string;
  addToCart: string;
  updateItem: string;
  viewCart: string;
  itemsCount: string;
  cartTitle: string;
  cartEmpty: string;
  orderNotesLabel: string;
  orderNotesPlaceholder: string;
  subtotal: string;
  tax: string;
  serviceCharge: string;
  total: string;
  placeOrder: string;
  placingOrder: string;
  tabMenu: string;
  tabOrders: string;
  tabBill: string;
  activeOrdersTitle: string;
  noOrdersYet: string;
  orderNumberPrefix: string;
  statusLabels: {
    received: string;
    accepted: string;
    preparing: string;
    ready: string;
    served: string;
    cancelled: string;
  };
  estimatedTimeLeft: string;
  pausedLabel: string;
  almostReadyLabel: string;
  cancelledReasonPrefix: string;
  addMoreItems: string;
  callWaiter: string;
  waiterCalledToast: string;
  needHelp: string;
  helpTitle: string;
  helpQuickChoices: string[];
  helpMessageLabel: string;
  helpMessagePlaceholder: string;
  sendHelpRequest: string;
  helpSentToast: string;
  requestBill: string;
  billRequestedToast: string;
  billTitle: string;
  billEmpty: string;
  servedItemsHeading: string;
  payAtCounterTitle: string;
  payAtCounterDesc: string;
  payAtCounterBtn: string;
  counterPaymentRecorded: string;
  payOnlineTitle: string;
  payOnlineDesc: string;
  payOnlineBtn: string;
  payOnlineNotConfigured: string;
  paymentPaidBadge: string;
  paymentPendingBadge: string;
  close: string;
  rateLimitError: string;
  genericError: string;
}

export const GUEST_MESSAGES: Record<GuestLocale, GuestMessages> = {
  en: {
    langToggleLabel: "हिंदी",
    loadingMenu: "Loading your table menu...",
    invalidQrTitle: "Invalid Table QR Code",
    invalidQrBody:
      "We could not find an active table for this QR code. Please scan the QR code on your table again or ask our staff for help.",
    tableOffTitle: "Table Currently Unavailable",
    tableOffBody:
      "Ordering for this table is currently paused by the restaurant. Please ask a staff member for assistance.",
    subscriptionUnavailableTitle: "Ordering is unavailable right now",
    subscriptionUnavailableBody:
      "This restaurant is not accepting mobile orders at the moment. Please ask a staff member for assistance.",
    orderingPausedBanner:
      "Online ordering is temporarily paused. You can still view the menu or call a waiter.",
    vegOnly: "Veg Only",
    allItems: "All",
    veg: "Veg",
    nonVeg: "Non-Veg",
    spice: {
      none: "No Spice",
      mild: "Mild",
      medium: "Medium",
      hot: "Spicy",
    },
    allergensPrefix: "Allergens:",
    prepMinsSuffix: "min",
    add: "Add",
    soldOut: "Sold Out",
    addonsHeading: "Optional Add-ons",
    itemNotesLabel: "Special instructions",
    itemNotesPlaceholder: "e.g., no onions, less spicy, extra crispy",
    addToCart: "Add to Cart",
    updateItem: "Update Item",
    viewCart: "View Cart",
    itemsCount: "items",
    cartTitle: "Your Order Cart",
    cartEmpty: "Your cart is empty. Add items from the menu to place an order.",
    orderNotesLabel: "Kitchen note for whole order (optional)",
    orderNotesPlaceholder: "e.g., serve starters together, allergies",
    subtotal: "Subtotal",
    tax: "Tax",
    serviceCharge: "Service Charge",
    total: "Total",
    placeOrder: "Place Order",
    placingOrder: "Sending to Kitchen...",
    tabMenu: "Menu",
    tabOrders: "Orders",
    tabBill: "Bill",
    activeOrdersTitle: "Your Table Orders",
    noOrdersYet: "No orders placed in this session yet.",
    orderNumberPrefix: "Order",
    statusLabels: {
      received: "Received",
      accepted: "Accepted",
      preparing: "Preparing",
      ready: "Ready",
      served: "Served",
      cancelled: "Cancelled",
    },
    estimatedTimeLeft: "Estimated time left",
    pausedLabel: "Paused",
    almostReadyLabel: "Almost ready",
    cancelledReasonPrefix: "Reason:",
    addMoreItems: "Add more items",
    callWaiter: "Call waiter",
    waiterCalledToast: "Waiter notified for your table.",
    needHelp: "Need help?",
    helpTitle: "How can we help?",
    helpQuickChoices: [
      "Water / Cutlery",
      "Clean Table",
      "Allergy / Spice Question",
      "Something Else",
    ],
    helpMessageLabel: "Message (optional)",
    helpMessagePlaceholder: "Tell us what you need at your table...",
    sendHelpRequest: "Send Request",
    helpSentToast: "Help request sent! Staff will be with you shortly.",
    requestBill: "Request bill",
    billRequestedToast: "Bill requested! Staff will bring it shortly.",
    billTitle: "Table Bill & Payment",
    billEmpty: "Once you place orders, your itemized bill will appear here.",
    servedItemsHeading: "Session Summary",
    payAtCounterTitle: "Pay at Counter",
    payAtCounterDesc: "Pay by cash, UPI or card at the counter or with your waiter.",
    payAtCounterBtn: "Confirm Pay at Counter",
    counterPaymentRecorded: "Pay at counter selected. Our staff has been notified.",
    payOnlineTitle: "Pay Online (UPI / Card via Razorpay)",
    payOnlineDesc: "Instant payment confirmed securely via Razorpay webhook.",
    payOnlineBtn: "Pay Now with Razorpay",
    payOnlineNotConfigured:
      "Online Razorpay payment is not enabled yet. Please choose Pay at Counter.",
    paymentPaidBadge: "Paid",
    paymentPendingBadge: "Pay at Counter Requested",
    close: "Close",
    rateLimitError: "Too many orders placed quickly. Please wait a moment before ordering again.",
    genericError: "Something went wrong. Please try again.",
  },
  hi: {
    langToggleLabel: "English",
    loadingMenu: "आपका मेन्यू लोड हो रहा है...",
    invalidQrTitle: "अमान्य टेबल QR कोड",
    invalidQrBody:
      "इस QR कोड के लिए कोई सक्रिय टेबल नहीं मिली। कृपया अपनी टेबल का QR फिर से स्कैन करें या स्टाफ से मदद लें।",
    tableOffTitle: "टेबल अभी उपलब्ध नहीं है",
    tableOffBody:
      "इस टेबल के लिए ऑर्डर अभी बंद है। कृपया स्टाफ से संपर्क करें।",
    subscriptionUnavailableTitle: "ऑर्डर अभी उपलब्ध नहीं है",
    subscriptionUnavailableBody:
      "यह रेस्टोरेंट अभी मोबाइल ऑर्डर स्वीकार नहीं कर रहा है। कृपया स्टाफ से सहायता लें।",
    orderingPausedBanner:
      "ऑनलाइन ऑर्डर अभी अस्थायी रूप से रुका हुआ है। आप मेन्यू देख सकते हैं या वेटर को बुला सकते हैं।",
    vegOnly: "केवल शाकाहारी",
    allItems: "सभी",
    veg: "शाकाहारी",
    nonVeg: "मांसाहारी",
    spice: {
      none: "बिना मिर्च",
      mild: "कम तीखा",
      medium: "मध्यम तीखा",
      hot: "तीखा",
    },
    allergensPrefix: "एलर्जी:",
    prepMinsSuffix: "मिनट",
    add: "जोड़ें",
    soldOut: "समाप्त",
    addonsHeading: "अतिरिक्त विकल्प",
    itemNotesLabel: "विशेष निर्देश",
    itemNotesPlaceholder: "जैसे: बिना प्याज़, कम तीखा",
    addToCart: "कार्ट में जोड़ें",
    updateItem: "अपडेट करें",
    viewCart: "कार्ट देखें",
    itemsCount: "आइटम",
    cartTitle: "आपका कार्ट",
    cartEmpty: "आपका कार्ट खाली है। ऑर्डर करने के लिए मेन्यू से आइटम चुनें।",
    orderNotesLabel: "पूरे ऑर्डर के लिए नोट (वैकल्पिक)",
    orderNotesPlaceholder: "जैसे: स्टार्टर साथ में परोसें",
    subtotal: "उप-योग",
    tax: "टैक्स",
    serviceCharge: "सर्विस चार्ज",
    total: "कुल राशि",
    placeOrder: "ऑर्डर भेजें",
    placingOrder: "रसोई में भेजा जा रहा है...",
    tabMenu: "मेन्यू",
    tabOrders: "ऑर्डर",
    tabBill: "बिल",
    activeOrdersTitle: "आपकी टेबल के ऑर्डर",
    noOrdersYet: "अभी तक कोई ऑर्डर नहीं दिया गया है।",
    orderNumberPrefix: "ऑर्डर",
    statusLabels: {
      received: "प्राप्त हुआ",
      accepted: "स्वीकृत",
      preparing: "बन रहा है",
      ready: "तैयार है",
      served: "परोसा गया",
      cancelled: "रद्द",
    },
    estimatedTimeLeft: "अनुमानित शेष समय",
    pausedLabel: "रुका हुआ",
    almostReadyLabel: "लगभग तैयार",
    cancelledReasonPrefix: "कारण:",
    addMoreItems: "और आइटम जोड़ें",
    callWaiter: "वेटर बुलाएं",
    waiterCalledToast: "आपकी टेबल के लिए वेटर को सूचित किया गया है।",
    needHelp: "मदद चाहिए?",
    helpTitle: "हम आपकी क्या मदद कर सकते हैं?",
    helpQuickChoices: [
      "पानी / कटलरी",
      "टेबल साफ करें",
      "एलर्जी / मिर्च की जानकारी",
      "अन्य मदद",
    ],
    helpMessageLabel: "संदेश (वैकल्पिक)",
    helpMessagePlaceholder: "बताएं कि आपको अपनी टेबल पर क्या चाहिए...",
    sendHelpRequest: "अनुरोध भेजें",
    helpSentToast: "सहायता अनुरोध भेजा गया! स्टाफ जल्द ही आएगा।",
    requestBill: "बिल मंगाएं",
    billRequestedToast: "बिल का अनुरोध भेजा गया है।",
    billTitle: "टेबल बिल और भुगतान",
    billEmpty: "ऑर्डर देने के बाद आपका बिल यहाँ दिखेगा।",
    servedItemsHeading: "सत्र विवरण",
    payAtCounterTitle: "काउंटर पर भुगतान करें",
    payAtCounterDesc: "काउंटर पर या वेटर को नकद, UPI या कार्ड से भुगतान करें।",
    payAtCounterBtn: "काउंटर पर भुगतान चुनें",
    counterPaymentRecorded: "काउंटर भुगतान चुना गया। स्टाफ को सूचित कर दिया गया है।",
    payOnlineTitle: "ऑनलाइन भुगतान (Razorpay UPI / कार्ड)",
    payOnlineDesc: "Razorpay वेबहुक द्वारा सुरक्षित और तुरंत पुष्टि।",
    payOnlineBtn: "Razorpay से भुगतान करें",
    payOnlineNotConfigured:
      "ऑनलाइन भुगतान अभी सक्रिय नहीं है। कृपया काउंटर पर भुगतान चुनें।",
    paymentPaidBadge: "भुगतान पूर्ण",
    paymentPendingBadge: "काउंटर भुगतान अनुरोधित",
    close: "बंद करें",
    rateLimitError: "बहुत जल्दी कई ऑर्डर भेजे गए। कृपया कुछ सेकंड प्रतीक्षा करें।",
    genericError: "कुछ गलत हो गया। कृपया पुनः प्रयास करें।",
  },
};

export function getGuestMessages(locale: GuestLocale): GuestMessages {
  return GUEST_MESSAGES[locale] ?? GUEST_MESSAGES.en;
}

