const CATEGORIES = [
  "wheel",
  "bumper_front",
  "bumper_rear",
  "winch",
  "roof_rack",
  "lightbar_roof",
  "headlights",
  "taillights",
  "doors",
  "hood",
  "snorkel",
  "spare_wheel",
];

const SPAWN = {
  bumper_front: [0, 0.55, 2.15],
  bumper_rear: [0, 0.55, -2.15],
  winch: [0, 0.75, 1.9],
  roof_rack: [0, 1.9, -0.2],
  lightbar_roof: [0, 2.05, 0.45],
  headlights: [0, 0.85, 2.2],
  taillights: [0, 0.9, -2.2],
  doors: [1.05, 1.0, 0.4],
  hood: [0, 1.2, 1.15],
  snorkel: [0.95, 1.6, 0.55],
  spare_wheel: [0, 1.2, -2.15],
};

function finite(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function vec3(value, fallback, limit, minimum) {
  const source = Array.isArray(value) ? value : [];
  const floor = minimum === undefined ? -limit : minimum;
  const result = [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    let next = finite(source[i], fallback[i]);
    if (next > limit) next = limit;
    if (next < floor) next = floor;
    result[i] = Math.round(next * 10000) / 10000;
  }
  return result;
}

function wrapAngle(value, fallback) {
  let n = finite(value, fallback);
  const turn = Math.PI * 2;
  n = n % turn;
  if (n > Math.PI) n -= turn;
  if (n < -Math.PI) n += turn;
  return Math.round(n * 10000) / 10000;
}

function placement(category, partId, source, partScale, offsetY) {
  const id = Number(partId);
  if (!(id > 0)) return null;
  const spawn = SPAWN[category] || [0, 1.2, 0];
  const scale = Number(partScale);
  const uniform = scale > 0 ? scale : 1;
  const lift = finite(offsetY, 0);
  const fallbackPosition = [spawn[0], spawn[1] + lift, spawn[2]];
  const fallbackScale = [uniform, uniform, uniform];
  const raw = source && typeof source === "object" ? source : {};
  return {
    partId: id,
    position: vec3(raw.position, fallbackPosition, 20),
    rotation: [
      wrapAngle(raw.rotation && raw.rotation[0], 0),
      wrapAngle(raw.rotation && raw.rotation[1], 0),
      wrapAngle(raw.rotation && raw.rotation[2], 0),
    ],
    scale: vec3(raw.scale, fallbackScale, 12, 0.02),
  };
}

function slotId(value) {
  if (!value) return null;
  if (typeof value === "object") {
    const id = Number(value.partId || value.id);
    return id > 0 ? id : null;
  }
  const id = Number(value);
  return id > 0 ? id : null;
}

function parseEquipped(value) {
  if (value && typeof value === "object") return value;
  try {
    return JSON.parse(String(value || "{}")) || {};
  } catch (error) {
    return {};
  }
}

function normalizeEquipped(value) {
  const parsed = parseEquipped(value);
  if (!parsed.roof_rack && parsed.roof) parsed.roof_rack = parsed.roof;
  if (!parsed.bumper_front && parsed.bumper) parsed.bumper_front = parsed.bumper;
  const result = {};
  CATEGORIES.forEach(function (category) {
    const slot = parsed[category];
    if (category === "wheel") {
      result.wheel = slotId(slot);
      return;
    }
    const id = slotId(slot);
    result[category] = id ? placement(category, id, slot, 1, 0) : null;
  });
  return result;
}

module.exports = {
  CATEGORIES: CATEGORIES,
  normalizeEquipped: normalizeEquipped,
  placement: placement,
  slotId: slotId,
};
