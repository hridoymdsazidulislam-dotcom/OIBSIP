import bcrypt from 'bcryptjs';
import { env } from '../config/env.ts';
import { dataService } from './dataService.ts';

export async function seedDatabase(): Promise<void> {
  // 1. Seed default Admin from env if configured
  if (env.adminEmail && env.adminPassword) {
    const existingAdmin = await dataService.findAdminByEmail(env.adminEmail);
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(env.adminPassword, 10);
      await dataService.upsertAdmin({
        name: 'Kitchen Administrator',
        email: env.adminEmail,
        passwordHash,
      });
      console.log(`Seeded admin account from environment: ${env.adminEmail}`);
    }
  }

  // 2. Seed Notification Settings if missing
  const existingSettings = await dataService.getNotificationSettings();
  if (!existingSettings) {
    const firstAdmin = await dataService.findFirstAdmin();
    await dataService.upsertNotificationSettings({
      adminEmail: env.adminEmail || firstAdmin?.email || 'alerts@pizzanova.local',
      lowStockAlertsEnabled: true,
      defaultThreshold: env.lowStockThreshold || 20,
      cronSchedule: '0 * * * *',
    });
  }

  // 3. Seed Inventory (5 bases, 5 sauces, 4 cheeses, 7 vegetables) if empty
  const existingInventory = await dataService.listInventory();
  if (existingInventory.length === 0) {
    const inventorySeed = [
      // 5 Pizza Bases
      {
        name: 'Neapolitan Sourdough',
        category: 'base' as const,
        description: '48-hour cold-fermented airy artisan crust with blistered edges.',
        price: 160,
        stock: 48,
        unit: 'units',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Classic Hand-Tossed',
        category: 'base' as const,
        description: 'Golden crisp exterior with a soft, foldable pizzeria crumb.',
        price: 140,
        stock: 56,
        unit: 'units',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Crispy Thin Crust',
        category: 'base' as const,
        description: 'Roman-style cracker-crisp thin crust baked at high deck heat.',
        price: 130,
        stock: 42,
        unit: 'units',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Cheese Burst Crust',
        category: 'base' as const,
        description: 'Double-sealed rim filled with molten cheddar-mozzarella cream.',
        price: 210,
        stock: 18, // Intentionally near threshold to showcase low-stock awareness!
        unit: 'units',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Whole Wheat Ancient Grain',
        category: 'base' as const,
        description: 'Stone-milled whole wheat dough enriched with toasted flax.',
        price: 155,
        stock: 32,
        unit: 'units',
        threshold: 20,
        isAvailable: true,
      },

      // 5 Pizza Sauces
      {
        name: 'San Marzano Marinara',
        category: 'sauce' as const,
        description: 'Crushed plum tomatoes simmered with sea salt, garlic, and sweet basil.',
        price: 55,
        stock: 64,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },
      {
        name: 'Smoky Hickory BBQ',
        category: 'sauce' as const,
        description: 'Slow-reduced molasses, smoked paprika, and tangy apple cider glaze.',
        price: 65,
        stock: 45,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },
      {
        name: 'Roasted Garlic Alfredo',
        category: 'sauce' as const,
        description: 'Velvety roasted elephant garlic cream infused with white pepper.',
        price: 75,
        stock: 38,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },
      {
        name: 'Calabrian Chili Arrabbiata',
        category: 'sauce' as const,
        description: 'Fiery Calabrian red chilies folded into vine-ripened tomato puree.',
        price: 65,
        stock: 34,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },
      {
        name: 'Genovese Basil Pesto',
        category: 'sauce' as const,
        description: 'Fresh sweet basil pounded with cold-pressed olive oil and pine nuts.',
        price: 85,
        stock: 28,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },

      // 4 Cheeses
      {
        name: 'Fior di Latte Mozzarella',
        category: 'cheese' as const,
        description: 'Fresh stretched-curd mozzarella with a clean, milky melt.',
        price: 95,
        stock: 72,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Aged Sharp Cheddar',
        category: 'cheese' as const,
        description: '12-month cave-aged golden cheddar for bold, nutty depth.',
        price: 105,
        stock: 40,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },
      {
        name: 'Parmigiano Reggiano Blend',
        category: 'cheese' as const,
        description: '24-month aged parmesan shaved over creamy low-moisture mozzarella.',
        price: 120,
        stock: 36,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },
      {
        name: 'Artisan Vegan Cashew Mozzarella',
        category: 'cheese' as const,
        description: 'Cultured plant-based mozzarella crafted for golden bubbling melt.',
        price: 115,
        stock: 24,
        unit: 'portions',
        threshold: 15,
        isAvailable: true,
      },

      // 7 Vegetables
      {
        name: 'Caramelized Red Onion',
        category: 'vegetable' as const,
        description: 'Thinly shaved red onions charred crisp in the wood-fired oven.',
        price: 35,
        stock: 80,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Fire-Roasted Bell Peppers',
        category: 'vegetable' as const,
        description: 'Sweet red and yellow bell pepper strips.',
        price: 40,
        stock: 68,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Cremini & Portobello Mushrooms',
        category: 'vegetable' as const,
        description: 'Savory herb-roasted wild mushroom slices.',
        price: 55,
        stock: 52,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Kalamata Black Olives',
        category: 'vegetable' as const,
        description: 'Briny pitted Mediterranean olives.',
        price: 45,
        stock: 60,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Heirloom Cherry Tomatoes',
        category: 'vegetable' as const,
        description: 'Sweet halved cherry tomatoes that blister in the oven.',
        price: 40,
        stock: 58,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Pickled Jalapenos',
        category: 'vegetable' as const,
        description: 'Crisp zesty green jalapeno rings for bright heat.',
        price: 35,
        stock: 46,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
      {
        name: 'Charred Sweet Corn',
        category: 'vegetable' as const,
        description: 'Golden sweet corn kernels roasted with sea salt.',
        price: 35,
        stock: 55,
        unit: 'portions',
        threshold: 20,
        isAvailable: true,
      },
    ];

    for (const item of inventorySeed) {
      await dataService.createInventoryItem(item);
    }
    console.log(`Seeded ${inventorySeed.length} inventory items`);
  }

  // 4. Seed Signature Pizzas if empty
  const existingPizzas = await dataService.listPizzas();
  if (existingPizzas.length === 0) {
    const pizzasSeed = [
      {
        name: 'Margherita Classica',
        slug: 'margherita-classica',
        category: 'Classic' as const,
        description:
          '48-hour sourdough crust, crushed San Marzano tomatoes, fresh Fior di Latte mozzarella, sweet basil, and extra-virgin olive oil.',
        price: 349,
        image: '/src/assets/images/pizza_margherita_1796892872909.jpg',
        prepTimeMinutes: 16,
        isPopular: true,
        isAvailable: true,
        defaultIngredients: {
          baseName: 'Neapolitan Sourdough',
          sauceName: 'San Marzano Marinara',
          cheeseName: 'Fior di Latte Mozzarella',
          vegetableNames: ['Heirloom Cherry Tomatoes'],
        },
      },
      {
        name: 'Cup & Char Pepperoni',
        slug: 'cup-char-pepperoni',
        category: 'Signature' as const,
        description:
          'Hand-tossed golden crust topped with crispy cupped pepperoni, bubbling mozzarella, wild oregano, and hot chili flake finish.',
        price: 479,
        image: '/src/assets/images/pizza_pepperoni_1796892873222.jpg',
        prepTimeMinutes: 18,
        isPopular: true,
        isAvailable: true,
        defaultIngredients: {
          baseName: 'Classic Hand-Tossed',
          sauceName: 'San Marzano Marinara',
          cheeseName: 'Fior di Latte Mozzarella',
          vegetableNames: ['Caramelized Red Onion'],
        },
      },
      {
        name: 'Garden Veggie Supreme',
        slug: 'garden-veggie-supreme',
        category: 'Classic' as const,
        description:
          'Fire-roasted red & yellow bell peppers, cremini mushrooms, Kalamata olives, red onion rings, and blistered cherry tomatoes.',
        price: 429,
        image: '/src/assets/images/pizza_veggie_supreme_1796892872240.jpg',
        prepTimeMinutes: 18,
        isPopular: true,
        isAvailable: true,
        defaultIngredients: {
          baseName: 'Classic Hand-Tossed',
          sauceName: 'San Marzano Marinara',
          cheeseName: 'Fior di Latte Mozzarella',
          vegetableNames: [
            'Fire-Roasted Bell Peppers',
            'Cremini & Portobello Mushrooms',
            'Kalamata Black Olives',
            'Caramelized Red Onion',
            'Heirloom Cherry Tomatoes',
          ],
        },
      },
      {
        name: 'White Truffle & Wild Mushroom',
        slug: 'white-truffle-mushroom',
        category: 'Gourmet' as const,
        description:
          'Roasted garlic alfredo base layered with wild portobello & cremini mushrooms, shaved Parmigiano Reggiano, and fresh thyme.',
        price: 529,
        image: '/src/assets/images/pizza_truffle_mushroom_1796892873649.jpg',
        prepTimeMinutes: 20,
        isPopular: true,
        isAvailable: true,
        defaultIngredients: {
          baseName: 'Neapolitan Sourdough',
          sauceName: 'Roasted Garlic Alfredo',
          cheeseName: 'Parmigiano Reggiano Blend',
          vegetableNames: ['Cremini & Portobello Mushrooms', 'Caramelized Red Onion'],
        },
      },
      {
        name: 'Smoky BBQ Fiesta',
        slug: 'smoky-bbq-fiesta',
        category: 'Spicy' as const,
        description:
          'Hickory BBQ glaze, charred sweet corn, crisp jalapeno rings, roasted bell peppers, red onions, and aged cheddar-mozzarella blend.',
        price: 459,
        image: '/src/assets/images/pizza_bbq_smoked_1796892873696.jpg',
        prepTimeMinutes: 18,
        isPopular: false,
        isAvailable: true,
        defaultIngredients: {
          baseName: 'Crispy Thin Crust',
          sauceName: 'Smoky Hickory BBQ',
          cheeseName: 'Aged Sharp Cheddar',
          vegetableNames: [
            'Charred Sweet Corn',
            'Pickled Jalapenos',
            'Fire-Roasted Bell Peppers',
            'Caramelized Red Onion',
          ],
        },
      },
      {
        name: 'Diavola Calabrian Fire',
        slug: 'diavola-calabrian-fire',
        category: 'Spicy' as const,
        description:
          'Fiery Calabrian chili arrabbiata sauce over blistered sourdough with aged cheddar, jalapenos, olives, and roasted peppers.',
        price: 469,
        image: '/src/assets/images/hero_artisan_pizza_1796892872890.jpg',
        prepTimeMinutes: 17,
        isPopular: false,
        isAvailable: true,
        defaultIngredients: {
          baseName: 'Neapolitan Sourdough',
          sauceName: 'Calabrian Chili Arrabbiata',
          cheeseName: 'Aged Sharp Cheddar',
          vegetableNames: ['Pickled Jalapenos', 'Kalamata Black Olives', 'Fire-Roasted Bell Peppers'],
        },
      },
    ];

    for (const pizza of pizzasSeed) {
      await dataService.createPizza(pizza);
    }
    console.log(`Seeded ${pizzasSeed.length} signature pizzas`);
  }
}
