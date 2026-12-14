import type { Request, Response } from 'express';
import { dataService } from '../services/dataService.ts';

async function buildEnrichedPizzas() {
  const [pizzas, inventory, salesSummary] = await Promise.all([
    dataService.listPizzas(),
    dataService.listInventory(),
    dataService.aggregatePizzaSales(),
  ]);

  const invByName = new Map(inventory.map((i) => [i.name.toLowerCase(), i]));
  const salesByPizzaId = new Map(salesSummary.rankings.map((r) => [r.pizzaId, r]));

  // Top 3 genuinely sold pizzas (totalSold > 0) receive Best Seller designation
  const topBestSellerIds = new Set(
    salesSummary.rankings
      .filter((r) => r.totalSold > 0)
      .slice(0, 3)
      .map((r) => r.pizzaId)
  );

  const pizzasWithStats = pizzas
    .filter((p) => p.isAvailable)
    .map((p) => {
      const requiredNames = [
        p.defaultIngredients.baseName,
        p.defaultIngredients.sauceName,
        p.defaultIngredients.cheeseName,
        ...p.defaultIngredients.vegetableNames,
      ];
      const inStock = requiredNames.every((name) => {
        const inv = invByName.get(name.toLowerCase());
        return !inv || (inv.isAvailable && inv.stock > 0);
      });

      const stats = salesByPizzaId.get(p.id);
      const totalSold = stats?.totalSold ?? 0;

      return {
        ...p,
        inStock,
        totalSold,
        totalRevenue: stats?.totalRevenue ?? 0,
        orderCount: stats?.orderCount ?? 0,
        salesRank: stats?.rank ?? null,
        isBestSeller: totalSold > 0 && topBestSellerIds.has(p.id),
      };
    });

  return {
    pizzasWithStats,
    inventory,
  };
}

export async function getCatalog(_req: Request, res: Response): Promise<void> {
  const { pizzasWithStats, inventory } = await buildEnrichedPizzas();

  const bases = inventory.filter((i) => i.category === 'base');
  const sauces = inventory.filter((i) => i.category === 'sauce');
  const cheeses = inventory.filter((i) => i.category === 'cheese');
  const vegetables = inventory.filter((i) => i.category === 'vegetable');

  res.json({
    pizzas: pizzasWithStats,
    builderOptions: {
      bases,
      sauces,
      cheeses,
      vegetables,
    },
  });
}

export async function getTopSellingPizzas(_req: Request, res: Response): Promise<void> {
  const { pizzasWithStats } = await buildEnrichedPizzas();
  const topSelling = [...pizzasWithStats]
    .sort(
      (a, b) =>
        b.totalSold - a.totalSold ||
        b.totalRevenue - a.totalRevenue ||
        a.name.localeCompare(b.name)
    )
    .slice(0, 6);

  res.json({ pizzas: topSelling });
}
