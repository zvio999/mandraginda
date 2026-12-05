export const PART_CATEGORIES = [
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

export const ACCESSORY_CATEGORIES = PART_CATEGORIES.filter((category) => category !== "wheel");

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

export function slotId(value) {
  if (!value) return null;
  if (typeof value === "object") {
    const id = Number(value.partId || value.id);
    return id > 0 ? id : null;
  }
  const id = Number(value);
  return id > 0 ? id : null;
}

export function defaultPlacement(category, part) {
  const spawn = SPAWN[category] || [0, 1.2, 0];
  const scale = Number(part && part.scale) || 1;
  const lift = Number(part && part.offset_y) || 0;
  return {
    partId: Number(part && part.id) || null,
    position: [spawn[0], spawn[1] + lift, spawn[2]],
    rotation: [0, 0, 0],
    scale: [scale, scale, scale],
  };
}

function vector(value, fallback) {
  const source = Array.isArray(value) ? value : [];
  return [0, 1, 2].map((index) => {
    const n = Number(source[index]);
    return Number.isFinite(n) ? n : fallback[index];
  });
}

export function readEquipped(raw) {
  const source = Object.assign({}, raw || {});
  if (!source.roof_rack && source.roof) source.roof_rack = source.roof;
  if (!source.bumper_front && source.bumper) source.bumper_front = source.bumper;
  const result = {};
  PART_CATEGORIES.forEach((category) => {
    const value = source[category];
    if (category === "wheel") {
      result.wheel = slotId(value);
      return;
    }
    const id = slotId(value);
    if (!id) {
      result[category] = null;
      return;
    }
    const base = defaultPlacement(category, { id: id, scale: 1, offset_y: 0 });
    if (value && typeof value === "object") {
      result[category] = {
        partId: id,
        position: vector(value.position, base.position),
        rotation: vector(value.rotation, base.rotation),
        scale: vector(value.scale, base.scale),
      };
      return;
    }
    result[category] = base;
  });
  return result;
}

export function placementSignature(slot) {
  if (!slot || !slot.position) return "";
  return slot.position.join(",") + "|" + slot.rotation.join(",") + "|" + slot.scale.join(",");
}
