"use client";
import * as T from "three";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { useState, useLayoutEffect, useEffect, useRef, useMemo } from "react";
import { threat } from "./modes";
import { coords, colors, names, Snapshot, ids } from "./game";
import { terrain, Land, Y, rise } from "./terrain";
import { Flag, Good } from "./symbols";
import { Leaf, Shield, Users } from "lucide-react";
type View = { x: number; y: number; k: number };
function World({
  data,
  position,
  refresh,
  hover,
  s,
  hit,
}: {
  data: Land;
  position: React.MutableRefObject<View>;
  refresh: React.MutableRefObject<() => void>;
  hover: number;
  s: Snapshot;
  hit: React.MutableRefObject<(x: number, y: number) => number>;
}) {
  const world = useMemo(() => terrain(data), [data]);
  const { camera, invalidate, gl } = useThree();
  useEffect(
    () => () => {
      world.group.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
          obj.geometry.dispose();
          obj.material.map?.dispose();
          obj.material.dispose();
          if (obj instanceof T.InstancedMesh) obj.dispose();
        }
      });
    },
    [world],
  );
  useEffect(() => {
    const ray = new T.Raycaster();
    hit.current = (x, y) => {
      ray.setFromCamera(new T.Vector2(x, y), camera);
      return (
        ray.intersectObjects(world.hits, false)[0]?.object.userData.id ?? -1
      );
    };
    const ctx = gl.getContext(),
      info = ctx.getExtension("WEBGL_debug_renderer_info");
    gl.domElement.dataset.gpu = info
      ? ctx.getParameter(info.UNMASKED_RENDERER_WEBGL)
      : "unknown";
  }, [world, camera, gl, hit]);
  useLayoutEffect(() => {
    refresh.current = () => invalidate();
    invalidate();
  }, [hover, s, invalidate, refresh]);
  useFrame(() => {
    const view = position.current;
    camera.position.set(view.x, view.y / rise - 150, 300);
    camera.lookAt(view.x, view.y / rise, 0);
    camera.zoom = view.k;
    camera.updateProjectionMatrix();
    let needs = false;
    world.countries.forEach((c, i) => {
      const out = !s.n[i].pop,
        goal = out ? -2.2 : hover === i ? 1.45 : 0;
      const diff = goal - c.position.z;
      if (Math.abs(diff) > 0.02) {
        c.position.z += diff * 0.25;
        needs = true;
      }
      c.children.forEach((child) => {
        if (child instanceof T.Group) child.visible = !out;
        if (child instanceof T.LineSegments) {
          child.material.color.set(hover === i ? "#fffdd0" : colors[i >> 1]);
          child.material.opacity = hover === i ? 1 : 0.7;
        }
      });
      c.visible = true;
      const m = c.children[0] as
        T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> | undefined;
      if (m) {
        m.material.map = out ? null : world.texture;
        m.material.color.setScalar(out ? 0.25 : hover === i ? 1.32 : 1);
        if (out && !m.userData.gray) {
          m.userData.gray = true;
          m.material.needsUpdate = true;
        }
      }
    });
    if (needs) invalidate();
  });
  return (
    <>
      <color attach="background" args={["#0988b9"]} />
      <ambientLight intensity={1.75} />
      <directionalLight position={[-60, 40, 90]} intensity={2.4} />
      <primitive object={world.group} />
    </>
  );
}
const pos = coords.map(([x, y]) => [x, -Y(y) * rise]);
const offset = [
  [1, 16],
  [3, -10],
  [-1, -10],
  [-4, -9],
  [-7, -11],
  [2, -10],
  [11, 8],
  [-4, -11],
];
const paths = [
  "M-101 -30 Q-85 -23 -80 1 T-52 29 Q-22 63 0 31 T45 -12",
  "M-101 -30 Q-57 -64 -28 -38 T45 -12 Q65 9 78 -8 Q96 -5 100 -26 Q120 -50 138 -27",
  "M138 -27 Q155 -3 121 -11 Q109 11 134 47 C196 30 171 -21 142 -30",
  "M-52 29 Q-82 74 -121 41 T-216 64",
  "M78 -8 Q89 62 134 47",
];
function Boat({ x, y }: { x: number; y: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"} strokeLinejoin="round">
      <ellipse rx="5" ry="1.2" cy="3" fill="#08739d" />
      <path
        d="M-5 0H5L3 2.4H-3Z"
        fill="#9b4d24"
        stroke="#ffe3a3"
        strokeWidth=".5"
      />
      <path d="M0 0V-8" stroke="#7e4723" strokeWidth=".6" />
      <path d="M-.5 -7L-4 -1H-.5 M.5 -6L4 -1H.5" fill="#fff9d6" />
      <path d="M0 -8L3 -7L0 -6Z" fill="#e54a41" />
    </g>
  );
}
export type MapControls = { zoom: (factor: number) => void; home: () => void };
export default function MapView({
  s,
  selected,
  open,
  controls,
}: {
  s: Snapshot;
  selected: number;
  open: (i: number) => void;
  controls: React.MutableRefObject<MapControls | null>;
}) {
  const [data, set] = useState<Land>(),
    [error, fail] = useState(false),
    [hover, H] = useState(-1);
  const [size, resize] = useState([innerWidth, innerHeight]);
  const [w, h] = size,
    small = w < 800;
  const base = Math.max(
    0.45,
    Math.min(
      (w - (small ? 16 : Math.min(290, w * 0.2))) / 355,
      (h - (small ? 214 : 165)) / 178,
    ),
  );
  const ref = useRef({ x: 0, y: 0, k: base }),
    view = ref.current,
    refresh = useRef<() => void>(() => {}),
    root = useRef<HTMLDivElement>(null),
    [compact, C] = useState(small && base < 2.3),
    prior = useRef<View | null>(null),
    anim = useRef(0);
  const pointers = useRef(new Map<number, number[]>()),
    click = useRef<number[]>([]),
    hit = useRef((x: number, y: number) => -1);
  useEffect(() => {
    fetch("/world.json")
      .then((r) => r.json())
      .then(set)
      .catch(() => fail(true));
    const cb = () => resize([innerWidth, innerHeight]);
    window.addEventListener("resize", cb);
    return () => {
      window.removeEventListener("resize", cb);
      cancelAnimationFrame(anim.current);
    };
  }, []);
  const clamp = (n: number, max: number) => Math.max(-max, Math.min(n, max));
  function update(v: View) {
    const k = Math.min(base * (small ? 10 : 4.5), Math.max(base, v.k));
    ref.current = {
      k,
      x: clamp(v.x, Math.max(0, 198 - w / (2 * k))),
      y: clamp(v.y, small ? 94 : Math.max(0, 110 - h / (2 * k))),
    };
    const centerX = w / 2 - ref.current.x * k,
      centerY = h / 2 + ref.current.y * k;
    const node = root.current;
    if (node) {
      node
        .querySelector(".routes>g")
        ?.setAttribute(
          "transform",
          "translate(" + centerX + " " + centerY + ") scale(" + k + ")",
        );
      node.querySelectorAll<HTMLElement>(".marker").forEach((m, i) => {
        m.style.transform =
          "translate3d(" +
          (centerX + pos[i][0] * k) +
          "px," +
          (centerY + pos[i][1] * k) +
          "px,0)";
      });
      const arc = s.arc;
      if (arc) {
        const ax = centerX + pos[arc.a][0] * k,
          ay = centerY + pos[arc.a][1] * k,
          bx = centerX + pos[arc.b][0] * k,
          by = centerY + pos[arc.b][1] * k;
        node
          .querySelector("#deal")
          ?.setAttribute(
            "d",
            "M" +
              ax +
              " " +
              ay +
              " Q" +
              (ax + bx) / 2 +
              " " +
              (Math.min(ay, by) - 130) +
              " " +
              bx +
              " " +
              by,
          );
      }
      const c = small && k < 2.3;
      if (c !== compact) C(c);
    }
    refresh.current();
  }
  function fly(to: View) {
    cancelAnimationFrame(anim.current);
    const t = performance.now(),
      from = ref.current;
    function frame(now: number) {
      const p = 1 - Math.pow(1 - Math.min(1, (now - t) / 520), 3);
      update({
        x: from.x + (to.x - from.x) * p,
        y: from.y + (to.y - from.y) * p,
        k: from.k + (to.k - from.k) * p,
      });
      if (p < 1) anim.current = requestAnimationFrame(frame);
    }
    anim.current = requestAnimationFrame(frame);
  }
  function zoom(f: number, x = w / 2, y = h / 2) {
    const v = ref.current,
      k = Math.min(base * (small ? 10 : 4.5), Math.max(base, v.k * f)),
      q = 1 / v.k - 1 / k;
    update({ k, x: v.x + (x - w / 2) * q, y: v.y - (y - h / 2) * q });
  }
  const home = () => fly({ x: 0, y: 0, k: base });
  controls.current = { zoom, home };
  useEffect(() => {
    if (selected < 0) {
      if (prior.current) fly(prior.current);
      else home();
      prior.current = null;
    } else {
      if (!prior.current) prior.current = ref.current;
      const k = base * (small ? 4 : 2.2);
      fly({
        x: pos[selected][0] + (small ? 0 : 125 / k),
        y: -pos[selected][1] - (small ? (h * 0.245) / k : 0),
        k,
      });
    }
  }, [selected, w, h]);
  const point = (x: number, y: number) =>
    hit.current((x / w) * 2 - 1, 1 - (y / h) * 2);
  const { k } = view,
    ox = w / 2 - view.x * k,
    oy = h / 2 + view.y * k;
  const px = (i: number) => ox + pos[i][0] * k,
    py = (i: number) => oy + pos[i][1] * k;
  const { war, climate } = threat(s.round, s.total, s.difficulty),
    alarm = s.live
      ? s.phase === 1
        ? s.time <= 70
        : s.phase === 2 && s.time >= (s.resultSeconds ?? 60) - 3
      : s.time <= 70 && s.time >= 57;
  const arc = s.arc;
  useEffect(() => {
    if (arc)
      root.current
        ?.querySelector<SVGAnimateMotionElement>("#transfer")
        ?.beginElement();
  }, [arc?.id]);
  return (
    <div
      ref={root}
      className={
        "map " +
        ((s.live
          ? s.phase === 2 && s.time === s.resultSeconds
          : s.time === 60) && war
          ? "shake"
          : "")
      }
      onWheel={(e) => {
        cancelAnimationFrame(anim.current);
        zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
      }}
      onPointerDown={(e) => {
        cancelAnimationFrame(anim.current);
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
        click.current =
          pointers.current.size === 1 ? [e.clientX, e.clientY] : [];
      }}
      onPointerMove={(e) => {
        const p = pointers.current,
          old = p.get(e.pointerId),
          x = e.clientX,
          y = e.clientY;
        if (!old) {
          if (e.pointerType === "mouse") H(point(x, y));
          return;
        }
        if (Math.hypot(click.current[0] - x, click.current[1] - y) > 5)
          click.current = [];
        if (p.size === 2) {
          const [u, v] = [...p.entries()].find(([i]) => i !== e.pointerId)![1];
          zoom(
            Math.hypot(x - u, y - v) /
              Math.max(1, Math.hypot(old[0] - u, old[1] - v)),
            (x + u) / 2,
            (y + v) / 2,
          );
        } else {
          const a = ref.current;
          update({
            k: a.k,
            x: a.x - (x - old[0]) / a.k,
            y: a.y + (y - old[1]) / a.k,
          });
        }
        p.set(e.pointerId, [x, y]);
      }}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        if (click.current.length) {
          const i = point(e.clientX, e.clientY);
          if (i >= 0) open(i);
        }
        click.current = [];
      }}
    >
      {data ? (
        <Canvas
          orthographic
          frameloop="demand"
          dpr={[1, 1.4]}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          camera={{ near: 0.1, far: 900 }}
          fallback={<b>WebGL is unavailable. Enable graphics acceleration.</b>}
        >
          <World
            data={data}
            position={ref}
            refresh={refresh}
            hover={hover >= 0 ? hover : selected}
            s={s}
            hit={hit}
          />
        </Canvas>
      ) : (
        <div className="loading">
          {error ? "Map unavailable. Reload to retry." : "Charting the world…"}
        </div>
      )}
      <svg className="routes" width={w} height={h}>
        <g transform={"translate(" + ox + " " + oy + ") scale(" + k + ")"}>
          {paths.map((d) => (
            <path
              key={d}
              d={d}
              stroke="#ffffffcb"
              strokeDasharray="6 8"
              strokeWidth="3"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
          ))}
          <Boat x={-139} y={1} />
          <Boat x={-31} y={5} />
          <Boat x={59} y={51} />
          <Boat x={161} y={-14} />
          {s.pairs.map(([a, b]) => (
            <line
              key={a}
              x1={pos[a][0]}
              y1={pos[a][1]}
              x2={pos[b][0]}
              y2={pos[b][1]}
              stroke="#ed352d"
              strokeWidth={1}
              className="warline"
            />
          ))}
        </g>
        {arc && (
          <g key={arc.id} className="arc">
            <path
              id="deal"
              d={
                "M" +
                px(arc.a) +
                " " +
                py(arc.a) +
                " Q" +
                (px(arc.a) + px(arc.b)) / 2 +
                " " +
                (Math.min(py(arc.a), py(arc.b)) - 130) +
                " " +
                px(arc.b) +
                " " +
                py(arc.b)
              }
              fill="none"
              stroke="#ffea74"
              strokeWidth="5"
            />
            <g>
              <circle r="17" fill="#fffae7" />
              <g transform="translate(-11 -11)">
                <Good i={arc.g} />
              </g>
              <animateMotion
                id="transfer"
                begin="indefinite"
                dur="2.8s"
                fill="freeze"
              >
                <mpath href="#deal" />
              </animateMotion>
            </g>
          </g>
        )}
      </svg>
      {s.n.map((a, i) => {
        const x = px(i),
          y = py(i),
          dx = compact
            ? i === 6
              ? 19
              : 0
            : i === 7 && k < base * 1.18
              ? Math.min(-4, w - (w > 1100 ? 264 : 227) - x)
              : offset[i][0] * Math.min(k, 4),
          dy = offset[i][1] * Math.min(k, 4);
        return (
          <div
            key={i}
            className={
              "marker " +
              (i === selected ? "picked " : "") +
              (compact ? "compact " : "") +
              (alarm ? "alarm " : "") +
              (!a.pop ? "out" : "")
            }
            style={
              {
                left: 0,
                top: 0,
                transform: "translate3d(" + x + "px," + y + "px,0)",
                "--good": colors[i >> 1],
              } as React.CSSProperties
            }
          >
            <button
              className={"dot " + (i === 6 ? "beacon" : "")}
              title={names[i]}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => open(i)}
            />
            <button
              className="pin"
              aria-label={names[i] + " details"}
              style={{
                left: dx,
                top:
                  small && selected === i
                    ? -12
                    : dy + (dy > 0 ? (compact ? 22 : 49) : 0),
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseEnter={() => H(i)}
              onMouseLeave={() => H(-1)}
              onClick={() => open(i)}
            >
              <span className="badge">
                <Good i={i >> 1} white />
              </span>
              <span className="pinbody">
                <strong>
                  <Flag i={i} />
                  {i === 0 && !compact ? "India · " : ""}
                  {a.alias}
                </strong>
                <small>
                  <Users />
                  {a.pop}
                  <Leaf />
                  {a.lv[1]}
                  <Shield />
                  {a.lv[2]}
                </small>
                <i style={{ width: (a.pop / 150) * 100 + "%" }} />
              </span>
            </button>
            {s.damage && s.time >= (s.resultSeconds ?? 60) - 4 && (
              <b className="damage">−{s.damage[i]}</b>
            )}
          </div>
        );
      })}
      {alarm && (
        <div className={"storm " + (war ? "war" : "")}>
          {climate &&
            Array.from({ length: 42 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: ((i * 43) % 100) + "%",
                  animationDelay: -i * 0.37 + "s",
                }}
              />
            ))}
        </div>
      )}
    </div>
  );
}
