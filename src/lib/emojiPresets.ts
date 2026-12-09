/**
 * Curated emoji for the EmojiPicker, in grid order (6 per row): money,
 * home, family and education, travel, vehicles and celebration, health,
 * tech and pets. Labels are the cells' accessible names.
 */
export interface EmojiOption {
    emoji: string;
    label: string;
}

export const EMOJI_PRESETS: readonly EmojiOption[] = [
    { emoji: "💰", label: "Money bag" },
    { emoji: "🐷", label: "Piggy bank" },
    { emoji: "🏦", label: "Bank" },
    { emoji: "💎", label: "Gem" },
    { emoji: "🎯", label: "Target" },
    { emoji: "📈", label: "Growth" },
    { emoji: "🏠", label: "Home" },
    { emoji: "🛋️", label: "Furniture" },
    { emoji: "🔑", label: "Keys" },
    { emoji: "🏗️", label: "Renovation" },
    { emoji: "🌳", label: "Garden" },
    { emoji: "🪴", label: "Plant" },
    { emoji: "💍", label: "Wedding" },
    { emoji: "👶", label: "Baby" },
    { emoji: "👨‍👩‍👧", label: "Family" },
    { emoji: "🎓", label: "Graduation" },
    { emoji: "📚", label: "Books" },
    { emoji: "✏️", label: "School" },
    { emoji: "✈️", label: "Flight" },
    { emoji: "🏖️", label: "Beach" },
    { emoji: "🗺️", label: "Map" },
    { emoji: "🧳", label: "Luggage" },
    { emoji: "🏔️", label: "Mountain" },
    { emoji: "🚢", label: "Cruise" },
    { emoji: "🚗", label: "Car" },
    { emoji: "🏍️", label: "Motorbike" },
    { emoji: "🚲", label: "Bicycle" },
    { emoji: "🎉", label: "Party" },
    { emoji: "🎂", label: "Birthday" },
    { emoji: "🎁", label: "Gift" },
    { emoji: "🏥", label: "Medical" },
    { emoji: "💪", label: "Fitness" },
    { emoji: "💻", label: "Laptop" },
    { emoji: "📱", label: "Phone" },
    { emoji: "🐶", label: "Pet" },
    { emoji: "🐱", label: "Cat" },
];
