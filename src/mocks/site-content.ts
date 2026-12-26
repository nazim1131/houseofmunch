import { contactDetails } from "@/mocks/storefront-account";

/**
 * DEMO CONTENT — everything on the customer website that the owner will later
 * edit in the backend-powered Website CMS: branding, contact details, home page
 * headings and text, which home sections are shown, and page titles and
 * descriptions for search engines.
 *
 * Related editable content lives next to it in this folder: the menu
 * (`menu.ts`), home highlights (`storefront-home.ts`) and policy pages
 * (`storefront-policies.ts`). Food photos are listed in `src/lib/images.ts`.
 * Pages read all of it through `src/services/*`, so the CMS API can replace
 * these files without touching any page.
 */
export const siteContent = {
  branding: {
    name: "House of Munch",
    /** Letter inside the round logo mark. */
    mark: "M",
    footerBlurb:
      "Dedicated online ordering platform for House of Munch Cloud Kitchen. Online payment only; external delivery charges paid directly to delivery partner.",
  },
  contact: contactDetails,
  home: {
    /** Switch a home page section off to hide it. */
    sections: {
      hero: true,
      categories: true,
      bestSellers: true,
      about: true,
      testimonials: true,
      kitchen: true,
    },
    hero: {
      badge: "Fresh Cloud Kitchen • Made to Order",
      title: "Order Your Favorites.",
      description:
        "Big cravings deserve big flavours. Freshly prepared, full of flavour, and made to turn every bite into a happy moment.",
      quotes: ["Freshly Made, Always Delicious.", "Burgers That Hit Different."],
    },
    categories: {
      title: "Explore Our Menu",
      subtitle: "Six signature categories, cooked fresh to order.",
      allItemsLabel: "Explore All Dishes",
      allItemsTitle: "Hungry for More?",
    },
    bestSellers: {
      title: "Kitchen Best Sellers",
      subtitle: "Most-ordered dishes from our cloud kitchen this week.",
    },
    about: {
      badge: "Inside House of Munch",
      title: "From Our Kitchen To Your Doorstep",
      body: "We're a dedicated cloud kitchen focused on one thing — serving you delicious food, made with care, packed fresh, and delivered fast to your doorstep.",
      imageAlt:
        "House of Munch takeaway bag, burger box, peri fries cup and dipping sauce fresh from our cloud kitchen",
      features: [
        { icon: "timer", title: "Quick Turnaround" },
        { icon: "eco", title: "Quality Ingredients" },
        { icon: "takeout_dining", title: "Secure & Fresh Packing" },
      ],
    },
    testimonials: {
      title: "Loved by Regulars",
      subtitle: "Real feedback from House of Munch customers across town.",
    },
    kitchen: {
      title: "Find Our Central Kitchen",
      cta: "Start Your Order",
    },
  },
  seo: {
    home: {
      title: "Home — House of Munch",
      description: "Order your favorites fresh from the House of Munch cloud kitchen.",
    },
    menu: {
      title: "Menu — House of Munch",
      description: "Explore freshly made burgers, pizzas, sides and shakes.",
    },
    cart: {
      title: "Cart — House of Munch",
      description: "Review your Munch Bag, adjust quantities, and continue to checkout.",
    },
    checkout: {
      title: "Checkout — House of Munch",
      description: "Choose your delivery address and review your House of Munch demo checkout.",
    },
    orderSuccess: {
      title: "Order Success — House of Munch",
      description: "Review your confirmed House of Munch order and track kitchen progress.",
    },
    trackOrder: {
      title: "Track Order — House of Munch",
      description: "Follow your House of Munch order from acceptance to pickup.",
    },
    login: {
      title: "Customer Login — House of Munch",
      description:
        "Sign in to House of Munch with your email and password to order and track your food.",
    },
    register: {
      title: "Customer Registration — House of Munch",
      description:
        "Create your House of Munch account to order fresh dishes from our cloud kitchen.",
    },
    otpVerification: {
      title: "Email OTP Verification — House of Munch",
      description:
        "Confirm your email address with a one-time code to continue to your House of Munch account.",
    },
    account: {
      title: "My Account — House of Munch",
      description:
        "Manage your House of Munch profile, saved addresses and notification preferences.",
    },
    orders: {
      title: "My Orders — House of Munch",
      description: "View your current and previous House of Munch orders.",
    },
    orderDetails: {
      title: "Order Details — House of Munch",
      description: "Review ordered items, payment, delivery, and the order timeline.",
    },
    contact: {
      title: "Contact Us — House of Munch",
      description: "Reach the House of Munch kitchen team about an order, allergens or catering.",
    },
    privacyPolicy: {
      title: "Privacy Policy — House of Munch",
      description: "How House of Munch collects, uses and protects your information.",
    },
    terms: {
      title: "Terms & Conditions — House of Munch",
      description: "The terms that apply when you order from House of Munch.",
    },
    refundPolicy: {
      title: "Cancellation & Refund Policy — House of Munch",
      description: "When House of Munch orders can be cancelled and how refunds are handled.",
    },
  },
};

export type SitePageKey = keyof typeof siteContent.seo;
