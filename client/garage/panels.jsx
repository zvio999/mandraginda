import { useId, useState } from "react";
import { useGarage } from "./context.jsx";
import { slotId } from "./placements.js";
import {
  ArrowLeftIcon,
  CheckIcon,
  CloseIcon,
  ImagePlusIcon,
  LightbulbIcon,
  MountainIcon,
  MouseIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PencilIcon,
  RotateIcon,
  TrashIcon,
} from "./icons.jsx";

const ANGLE_LABELS = { front: "წინა", side: "გვერდითა", rear: "უკანა", detail: "დეტალი" };
const REQUIRED = ["front", "side", "rear"];
const MAX_WALL = 6;
const CAMERA_PRESETS = [
  { id: "front", label: "წინა ხედი" },
  { id: "side", label: "გვერდიდან" },
  { id: "rear", label: "უკანა ხედი" },
  { id: "wall", label: "კედლის პოსტერები" },
];
const LIGHT_COLORS = [
  { id: "orange", label: "ნარინჯისფერი", value: "#ec6c1b" },
  { id: "blue", label: "ელექტრო ლურჯი", value: "#0f7ce1" },
  { id: "white", label: "ცივი თეთრი", value: "#dfe8f3" },
];
const PART_TABS = [
  { id: "wheel", label: "დისკები და საბურავები" },
  { id: "bumper_front", label: "წინა ბამპერი" },
  { id: "bumper_rear", label: "უკანა ბამპერი" },
  { id: "winch", label: "ჯალამბარი" },
  { id: "roof_rack", label: "სახურავის საბარგული" },
  { id: "lightbar_roof", label: "სახურავის ლედი ბარი" },
  { id: "headlights", label: "წინა ფარები" },
  { id: "taillights", label: "უკანა ფარები" },
  { id: "doors", label: "კარები / მილის კარები" },
  { id: "hood", label: "კაპოტი" },
  { id: "snorkel", label: "შნორკელი" },
  { id: "spare_wheel", label: "სათადარიგო ბორბალი" },
];
const SPEC_FIELDS = [
  { key: "model", label: "მარკა/მოდელი" },
  { key: "year", label: "წელი" },
  { key: "tires", label: "საბურავების ზომა" },
  { key: "engine", label: "ძრავი" },
  { key: "mods", label: "მოდიფიკაციები", multiline: true },
];

export function TopBar() {
  const { specs, status, member } = useGarage();
  const ready = status === "ready";
  return (
    <header className="glass topbar">
      <div className="brand-row">
        <a href="/garage" className="brand" aria-label="Mandraginda.ge მთავარი">
          <span className="brand-mark"><MountainIcon /></span>
          <span className="brand-name">MANDRAGINDA<span>.GE</span></span>
        </a>
        <span className="rule" aria-hidden="true" />
        <div className="user-pill">
          <span className="avatar">{(member.name || "?").slice(0, 1)}</span>
          <span className="user-copy">
            <span className="user-name">{member.name}</span>
            <span className="user-handle">{member.handle}</span>
          </span>
          <span className="car-chip">{specs.model || "ავტომობილი"}</span>
        </div>
      </div>
      <div className="top-actions">
        <div role="status" aria-live="polite" className={ready ? "badge ok" : "badge warn"}>
          <span className="ping" />
          <span className={ready ? "" : "pulse"}>{ready ? "3D მოდელი მზადაა" : "მუშავდება 3D მოდელი..."}</span>
        </div>
        <a href="/garage" className="ghost-btn" aria-label="მთავარ გვერდზე დაბრუნება">
          <ArrowLeftIcon />
          <span className="back-label">მთავარ გვერდზე დაბრუნება</span>
        </a>
      </div>
    </header>
  );
}

export function PhotoPanel() {
  const [open, setOpen] = useState(true);
  if (!open) {
    return (
      <aside className="side left" aria-label="გარაჟის მართვა">
        <button type="button" className="glass collapse-btn" onClick={() => setOpen(true)}>
          <PanelLeftOpenIcon />
          გარაჟის მართვა
        </button>
      </aside>
    );
  }
  return (
    <aside className="side left" aria-label="გარაჟის მართვა">
      <div className="glass panel">
        <div className="panel-head">
          <div>
            <span className="kicker">Garage / 01</span>
            <h2>გარაჟის მართვა</h2>
          </div>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="პანელის ჩაკეცვა">
            <PanelLeftCloseIcon />
          </button>
        </div>
        <div className="panel-body thin-scroll">
          <PhotoSection />
          <SpecsCard />
        </div>
      </div>
    </aside>
  );
}

function PhotoSection() {
  const { photos, addPhotos, removePhoto, toggleWall, cycleAngle, error } = useGarage();
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const wallCount = photos.filter((photo) => photo.onWall).length;
  const covered = {};
  photos.forEach((photo) => { covered[photo.angle] = true; });

  return (
    <section className="block" aria-labelledby={inputId + "-title"}>
      <div className="block-title">
        <h3 id={inputId + "-title"}>ჩემი ავტომობილის ფოტოები <span> (კედლის პოსტერები)</span></h3>
        <span className="count">{wallCount}/{MAX_WALL}</span>
      </div>
      <label
        htmlFor={inputId}
        className={dragging ? "drop hot" : "drop"}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addPhotos(event.dataTransfer.files);
        }}
      >
        <span className="drop-icon"><ImagePlusIcon /></span>
        <span className="drop-title">ჩააგდე ფოტოები ან აირჩიე ფაილები</span>
        <span className="drop-note">ატვირთე 4 კუთხის ფოტო (წინა, გვერდითა, უკანა) 3D მოდელის დასამზადებლად</span>
        <input
          id={inputId}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(event) => {
            addPhotos(event.target.files);
            event.target.value = "";
          }}
        />
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <ul className="angles" aria-label="საჭირო კუთხეები">
        {REQUIRED.map((angle) => (
          <li key={angle} className={covered[angle] ? "angle ok" : "angle"}>
            {covered[angle] ? <CheckIcon /> : null}
            {ANGLE_LABELS[angle]}
          </li>
        ))}
      </ul>
      <ul className="photo-grid">
        {photos.map((photo) => (
          <li key={photo.id} className={photo.onWall ? "photo on" : "photo"}>
            <div className="photo-frame">
              <img src={photo.src} alt={(ANGLE_LABELS[photo.angle] || "დეტალი") + " ხედი — " + photo.fileName} />
              <button type="button" className="angle-tag" onClick={() => cycleAngle(photo)}>
                {ANGLE_LABELS[photo.angle] || ANGLE_LABELS.detail}
              </button>
              <button type="button" className="trash" onClick={() => removePhoto(photo.id)} aria-label={"ფოტოს წაშლა: " + photo.fileName}>
                <TrashIcon />
              </button>
            </div>
            <label className="wall-toggle">
              <span>აჩვენე კედელზე</span>
              <button
                type="button"
                role="switch"
                aria-checked={photo.onWall}
                className={photo.onWall ? "switch on" : "switch"}
                disabled={!photo.onWall && wallCount >= MAX_WALL}
                onClick={() => toggleWall(photo)}
              >
                <i />
              </button>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SpecsCard() {
  const { specs, setSpecs } = useGarage();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(specs);
  const baseId = useId();

  return (
    <section className="specs" aria-labelledby={baseId + "-title"}>
      <div className="block-title">
        <h3 id={baseId + "-title"}>ავტომობილის მახასიათებლები</h3>
        {editing ? (
          <div className="edit-actions">
            <button type="button" className="icon-btn" aria-label="გაუქმება" onClick={() => { setDraft(specs); setEditing(false); }}>
              <CloseIcon />
            </button>
            <button type="button" className="save-btn" onClick={() => { setSpecs(draft); setEditing(false); }}>
              <CheckIcon size={14} />
              შენახვა
            </button>
          </div>
        ) : (
          <button type="button" className="edit-btn" onClick={() => { setDraft(specs); setEditing(true); }}>
            <PencilIcon />
            რედაქტირება
          </button>
        )}
      </div>
      {editing ? (
        <form className="spec-form" onSubmit={(event) => { event.preventDefault(); setSpecs(draft); setEditing(false); }}>
          {SPEC_FIELDS.map((field) => {
            const id = baseId + "-" + field.key;
            return (
              <label key={field.key} htmlFor={id}>
                <span>{field.label}</span>
                {field.multiline ? (
                  <textarea id={id} rows={2} value={draft[field.key]} onChange={(event) => setDraft(Object.assign({}, draft, { [field.key]: event.target.value }))} />
                ) : (
                  <input id={id} value={draft[field.key]} onChange={(event) => setDraft(Object.assign({}, draft, { [field.key]: event.target.value }))} />
                )}
              </label>
            );
          })}
          <button type="submit" className="sr-only">შენახვა</button>
        </form>
      ) : (
        <dl>
          {SPEC_FIELDS.map((field) => (
            <div key={field.key}>
              <dt>{field.label}</dt>
              <dd>{specs[field.key] || "—"}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function TuningPanel() {
  const [open, setOpen] = useState(true);
  if (!open) {
    return (
      <aside className="side right" aria-label="ტიუნინგი და ნაწილები">
        <button type="button" className="glass collapse-btn" onClick={() => setOpen(true)}>
          <PanelRightOpenIcon />
          ტიუნინგი
        </button>
      </aside>
    );
  }
  return (
    <aside className="side right" aria-label="ტიუნინგი და ნაწილები">
      <div className="glass panel narrow">
        <div className="panel-head">
          <div>
            <span className="kicker">Tuning Studio</span>
            <h2>ტიუნინგი და ნაწილები</h2>
          </div>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="პანელის ჩაკეცვა">
            <PanelRightCloseIcon />
          </button>
        </div>
        <div className="panel-body thin-scroll">
          <PartsBrowser />
          <LightingControls />
        </div>
      </div>
    </aside>
  );
}

function PartsBrowser() {
  const { parts, equippedParts, equipPart, mountCapabilities } = useGarage();
  const [tab, setTab] = useState("wheel");
  const visible = parts.filter((part) => part.category === tab);
  const equippedId = slotId(equippedParts[tab]);
  const unsupported = tab === "wheel" && mountCapabilities && mountCapabilities.wheel === false;
  const counts = {};
  PART_TABS.forEach((item) => { counts[item.id] = 0; });
  parts.forEach((part) => {
    if (counts[part.category] !== undefined) counts[part.category] += 1;
  });

  return (
    <section className="block">
      <div className="tuning-category-picker">
        <label>
          <span>ნაწილის კატეგორია</span>
          <select value={tab} onChange={(event) => setTab(event.target.value)}>
            {PART_TABS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label + " · " + counts[item.id]}
              </option>
            ))}
          </select>
        </label>
        <span className={visible.length ? "category-count" : "category-count empty"}>
          {visible.length ? visible.length + " ნაწილი" : "ჯერ ცარიელია"}
        </span>
      </div>
      {unsupported ? (
        <p className="mount-notice">ამ მოდელზე ტიუნინგის წერტილები ჯერ არ არის დამატებული</p>
      ) : null}
      <div className="part-grid" role="tabpanel">
        <button
          type="button"
          aria-pressed={!equippedId}
          className={!equippedId ? "part reset on" : "part reset"}
          disabled={unsupported}
          onClick={() => equipPart(tab, null)}
        >
          <span className="part-shot part-reset-shot">×</span>
          <span className="part-copy">
            <span className="part-name">{tab === "wheel" ? "სტანდარტული / ქარხნული" : "მოხსნა"}</span>
            <span className="part-spec">{tab === "wheel" ? "ქარხნული მდგომარეობა" : "ნაწილის მოხსნა"}</span>
          </span>
        </button>
        {visible.map((part) => {
          const isSel = equippedId === Number(part.id);
          return (
            <button
              key={part.id}
              type="button"
              aria-pressed={isSel}
              className={isSel ? "part on" : "part"}
              disabled={unsupported}
              onClick={() => equipPart(tab, part.id)}
            >
              <span className="part-shot">
                {part.thumbnail_url
                  ? <img src={part.thumbnail_url} alt="" />
                  : <span className="part-glb">3D</span>}
              </span>
              <span className="part-copy">
                <span className="part-name">{part.name}</span>
                <span className="part-spec">{part.price || "3D ნაწილი"}</span>
              </span>
            </button>
          );
        })}
      </div>
      {!visible.length ? <p className="parts-empty">ამ კატეგორიაში ნაწილები ჯერ არ არის</p> : null}
    </section>
  );
}

function LightingControls() {
  const { lightColor, setLightColor, lightIntensity, setLightIntensity } = useGarage();
  return (
    <section className="lighting" aria-labelledby="lighting-title">
      <div className="block-title">
        <h3 id="lighting-title"><LightbulbIcon /> გარაჟის განათება</h3>
        <span className="live"><i /> აქტიური</span>
      </div>
      <div>
        <span id="light-color-label" className="field-label">ფერი</span>
        <div role="radiogroup" aria-labelledby="light-color-label" className="colors">
          {LIGHT_COLORS.map((color) => {
            const active = color.value === lightColor;
            return (
              <button key={color.id} type="button" role="radio" aria-checked={active} className={active ? "color on" : "color"} onClick={() => setLightColor(color.value)}>
                <i style={{ background: color.value, boxShadow: active ? "0 0 10px " + color.value : "none" }} />
                <span>{color.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <div className="block-title">
          <span id="light-intensity-label" className="field-label">ინტენსივობა</span>
          <span className="percent">{lightIntensity}%</span>
        </div>
        <input
          type="range"
          min="5"
          max="100"
          step="1"
          aria-labelledby="light-intensity-label"
          value={lightIntensity}
          style={{ "--p": lightIntensity + "%" }}
          onChange={(event) => setLightIntensity(Number(event.target.value))}
        />
      </div>
    </section>
  );
}

export function GizmoBar() {
  const { activePart, parts, equippedParts, gizmoMode, setGizmoMode, equipPart } = useGarage();
  const slot = activePart ? equippedParts[activePart] : null;
  const partId = slotId(slot);
  if (!activePart || activePart === "wheel" || !partId) return null;
  const part = parts.find((item) => Number(item.id) === partId);
  const modes = [
    ["translate", "Move"],
    ["rotate", "Rotate"],
    ["scale", "Scale"],
  ];
  return (
    <div className="gizmo-bar" role="toolbar" aria-label="ნაწილის განთავსება">
      <span className="gizmo-name">{part ? part.name : "ნაწილი"}</span>
      {modes.map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          className={gizmoMode === mode ? "on" : ""}
          aria-pressed={gizmoMode === mode}
          onClick={() => setGizmoMode(mode)}
        >
          {label}
        </button>
      ))}
      <button type="button" className="danger" onClick={() => equipPart(activePart, null)}>Delete</button>
    </div>
  );
}

export function CameraDock() {
  const { camera, requestCamera, spin, setSpin } = useGarage();
  return (
    <div className="glass dock">
      <span className="hint"><MouseIcon /> დაატრიალე მაუსით 360° • Zoom Scroll-ით</span>
      <span className="rule" aria-hidden="true" />
      <div role="group" aria-label="კამერის ხედები" className="views">
        {CAMERA_PRESETS.map((preset) => (
          <button key={preset.id} type="button" aria-pressed={camera && camera.preset === preset.id} className={camera && camera.preset === preset.id ? "view on" : "view"} onClick={() => requestCamera(preset.id)}>
            {preset.label}
          </button>
        ))}
        <button type="button" aria-pressed={spin} className={spin ? "view spin on" : "view spin"} onClick={() => setSpin(!spin)}>
          <RotateIcon spinning={spin} />
          პლატფორმის ტრიალი
        </button>
      </div>
    </div>
  );
}

export function Lightbox() {
  const { lightbox, closePhoto } = useGarage();
  if (!lightbox) return null;
  return (
    <div className="lightbox" onClick={closePhoto} role="presentation">
      <img src={lightbox} alt="" />
    </div>
  );
}
