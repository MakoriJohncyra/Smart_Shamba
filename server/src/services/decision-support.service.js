const DAY_MS = 24 * 60 * 60 * 1000;

export const YIELD_DROP_RULE = Object.freeze({
  recentDays: 3,
  baselineDays: 7,
  minimumRecentDays: 2,
  minimumBaselineDays: 3,
  thresholdPercent: 20,
});

function round(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function toDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(dateString, amount) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function getYieldDropWindow(asOf = toDateString()) {
  return {
    startDate: addDays(
      asOf,
      -(YIELD_DROP_RULE.recentDays + YIELD_DROP_RULE.baselineDays - 1),
    ),
    recentStartDate: addDays(asOf, -(YIELD_DROP_RULE.recentDays - 1)),
    endDate: asOf,
  };
}

export function detectYieldDrops(records, asOf = toDateString()) {
  const { recentStartDate, startDate, endDate } = getYieldDropWindow(asOf);
  const animals = new Map();

  for (const record of records) {
    const date = String(record.record_date).slice(0, 10);
    const quantity = Number(record.total_litres);

    if (
      date < startDate ||
      date > endDate ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      continue;
    }

    if (!animals.has(record.animal_id)) {
      animals.set(record.animal_id, {
        animal_id: record.animal_id,
        tag_number: record.tag_number,
        animal_name: record.animal_name,
        recent: [],
        baseline: [],
      });
    }

    const animal = animals.get(record.animal_id);
    if (date >= recentStartDate) {
      animal.recent.push(quantity);
    } else {
      animal.baseline.push(quantity);
    }
  }

  return [...animals.values()]
    .filter(
      (animal) =>
        animal.recent.length >= YIELD_DROP_RULE.minimumRecentDays &&
        animal.baseline.length >= YIELD_DROP_RULE.minimumBaselineDays,
    )
    .map((animal) => {
      const recentAverage = average(animal.recent);
      const baselineAverage = average(animal.baseline);
      const dropPercent =
        baselineAverage > 0
          ? ((baselineAverage - recentAverage) / baselineAverage) * 100
          : 0;

      return {
        animal_id: animal.animal_id,
        tag_number: animal.tag_number,
        animal_name: animal.animal_name,
        recent_average_litres: round(recentAverage),
        baseline_average_litres: round(baselineAverage),
        drop_percent: round(dropPercent),
        recent_days_recorded: animal.recent.length,
        baseline_days_recorded: animal.baseline.length,
      };
    })
    .filter((animal) => animal.drop_percent >= YIELD_DROP_RULE.thresholdPercent)
    .sort((a, b) => b.drop_percent - a.drop_percent);
}

export function calculateFeedCostPerLitre(totalCost, totalMilkLitres) {
  const milk = Number(totalMilkLitres);
  if (!Number.isFinite(milk) || milk <= 0) return null;

  const cost = Number(totalCost);
  if (!Number.isFinite(cost) || cost < 0) return null;
  return round(cost / milk);
}

export function calculateGrowthTargetProgress(
  target,
  currentWeight,
  asOf = toDateString(),
) {
  const startingWeight = Number(target.starting_weight_kg);
  const targetWeight = Number(target.target_weight_kg);
  const current = Number(currentWeight ?? startingWeight);
  const requiredGain = targetWeight - startingWeight;
  const gained = current - startingWeight;
  const remaining = Math.max(0, targetWeight - current);
  const targetDate = String(target.target_date).slice(0, 10);
  const daysRemaining = Math.ceil(
    (new Date(`${targetDate}T00:00:00Z`) -
      new Date(`${asOf}T00:00:00Z`)) /
      DAY_MS,
  );

  let status = "IN_PROGRESS";
  if (current >= targetWeight) status = "ACHIEVED";
  else if (daysRemaining < 0) status = "OVERDUE";

  return {
    current_weight_kg: round(current),
    weight_gained_kg: round(gained),
    weight_remaining_kg: round(remaining),
    progress_percentage:
      requiredGain > 0
        ? round(Math.min(100, Math.max(0, (gained / requiredGain) * 100)), 1)
        : 0,
    days_remaining: daysRemaining,
    required_daily_gain_kg:
      remaining > 0 && daysRemaining > 0
        ? round(remaining / daysRemaining, 3)
        : null,
    status,
  };
}

export function getNextFeedingDate(schedule, from = new Date()) {
  if (!schedule.is_active) return null;

  const today = toDateString(from);
  const startDate = String(schedule.start_date).slice(0, 10);
  const endDate = schedule.end_date
    ? String(schedule.end_date).slice(0, 10)
    : null;
  const currentTime = `${String(from.getHours()).padStart(2, "0")}:${String(
    from.getMinutes(),
  ).padStart(2, "0")}:${String(from.getSeconds()).padStart(2, "0")}`;
  const feedingTime = String(schedule.feeding_time).slice(0, 8);

  let candidate = today < startDate ? startDate : today;

  for (let attempts = 0; attempts < 8; attempts += 1) {
    if (endDate && candidate > endDate) return null;

    const matchesFrequency =
      schedule.frequency === "DAILY" ||
      (schedule.frequency === "WEEKLY" &&
        new Date(`${candidate}T00:00:00`).getDay() ===
          Number(schedule.day_of_week));

    if (
      matchesFrequency &&
      !(candidate === today && feedingTime <= currentTime)
    ) {
      return candidate;
    }

    candidate = addDays(candidate, 1);
  }

  return null;
}
