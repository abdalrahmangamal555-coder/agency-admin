import { useEffect, useRef, useState } from "react";
import { Button, Field, Input, Modal, Select } from "../../components/ui";

const FONTS = [
  { label: "SF Pro Black", value: '900 {s}px -apple-system, "SF Pro Display", "Helvetica Neue", sans-serif' },
  { label: "Impact", value: '{s}px Impact, "Arial Black", sans-serif' },
  { label: "Arial Black", value: '900 {s}px "Arial Black", Arial, sans-serif' },
  { label: "Georgia Bold", value: "bold {s}px Georgia, serif" },
];

/** Simple canvas editor: bold text, font/size/color, drag to position, save composite. */
export function OverlayEditor({ src, open, onClose, onSave }: { src: string; open: boolean; onClose: () => void; onSave: (dataUrl: string, text: string) => Promise<void> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const img = useRef<HTMLImageElement | null>(null);
  const [text, setText] = useState("BOLD TEXT");
  const [font, setFont] = useState(FONTS[0].value);
  const [size, setSize] = useState(12); // % of image height
  const [color, setColor] = useState("#FFFFFF");
  const [stroke, setStroke] = useState(true);
  const [pos, setPos] = useState({ x: 0.5, y: 0.82 });
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const drag = useRef(false);

  useEffect(() => {
    if (!open) return;
    setReady(false);
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => { img.current = i; setReady(true); };
    i.src = src;
  }, [src, open]);

  useEffect(() => {
    const c = canvas.current, i = img.current;
    if (!c || !i || !ready) return;
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(i, 0, 0);
    const px = Math.round((size / 100) * c.height);
    ctx.font = font.replace("{s}", String(px));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lines = text.split("\n");
    lines.forEach((line, n) => {
      const y = pos.y * c.height + (n - (lines.length - 1) / 2) * px * 1.05;
      if (stroke) { ctx.lineJoin = "round"; ctx.lineWidth = px * 0.14; ctx.strokeStyle = "rgba(0,0,0,0.9)"; ctx.strokeText(line, pos.x * c.width, y); }
      ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = px * 0.25;
      ctx.fillStyle = color;
      ctx.fillText(line, pos.x * c.width, y);
      ctx.shadowBlur = 0;
    });
  }, [ready, text, font, size, color, stroke, pos]);

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    setPos({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
  };

  async function save() {
    if (!canvas.current) return;
    setSaving(true);
    try { await onSave(canvas.current.toDataURL("image/jpeg", 0.92), text); onClose(); } finally { setSaving(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add text overlay" wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={save} disabled={!ready}>Save composite</Button></>}>
      <div className="space-y-4">
        <canvas ref={canvas} className="aspect-video w-full cursor-move rounded-md bg-glass" style={{ touchAction: "none" }}
          onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
          onPointerMove={move} onPointerUp={() => (drag.current = false)} />
        <p className="text-[12px] text-fg-2">Drag on the image to position the text.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Text" className="col-span-2"><Input value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <Field label="Font"><Select value={font} onChange={(e) => setFont(e.target.value)}>{FONTS.map((f) => <option key={f.label} value={f.value}>{f.label}</option>)}</Select></Field>
          <Field label="Color">
            <div className="flex items-center gap-2">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 cursor-pointer rounded-md border-[0.5px] border-line bg-transparent" />
              <label className="flex items-center gap-1.5 text-[13px] text-fg-2"><input type="checkbox" checked={stroke} onChange={(e) => setStroke(e.target.checked)} />Outline</label>
            </div>
          </Field>
          <Field label={`Size (${size}%)`} className="col-span-2 md:col-span-4"><input type="range" min={4} max={30} value={size} onChange={(e) => setSize(+e.target.value)} className="w-full accent-[#0A84FF]" /></Field>
        </div>
      </div>
    </Modal>
  );
}
