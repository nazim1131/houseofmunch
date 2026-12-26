// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export interface HomeContent {
  categoryNotes: Record<string, string>;
  bestSellers: { id: string; description: string }[];
  testimonials: { quote: string; name: string; rating: string }[];
}
export const homeContent: HomeContent = {
  categoryNotes: {
    pizza: "8 artisan pies",
    burgers: "10 smash burgers",
    sandwiches: "7 sourdough melts",
    fries: "6 loaded sides",
    rolls: "7 kathi wraps",
    shakes: "6 creamy shakes",
    parathas: "6 flaky classics",
  },
  bestSellers: [
    {
      id: "double-smash-melt",
      description:
        "Two seared beef patties, aged cheddar, caramelized onions, and house Munch sauce on brioche.",
    },
    {
      id: "charred-basil-margherita",
      description:
        "48-hour fermented dough, San Marzano tomato sauce, fresh buffalo mozzarella, and basil.",
    },
    {
      id: "smoky-paneer-kathi-roll",
      description:
        "Flaky griddle-toasted paratha wrapped around tandoor-charred paneer, pickled onions, and mint chutney.",
    },
  ],
  testimonials: [
    {
      quote:
        '"The Double Smash Melt still arrives piping hot with crispy edges. Easily our Friday night staple."',
      name: "Maya Lin",
      rating: "5.0 ★",
    },
    {
      quote:
        '"Ordering direct is so clean—OTP login took ten seconds and live prep updates told us exactly when it was ready."',
      name: "Devon Brooks",
      rating: "5.0 ★",
    },
    {
      quote:
        '"Their Paneer Kathi Roll and Peri Fries never miss. Generous portions and zero soggy packaging."',
      name: "Priya Nair",
      rating: "4.9 ★",
    },
  ],
};
