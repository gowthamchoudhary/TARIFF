import { useState } from "react";
import {
  FlagTriangleRight,
  Ship,
  Compass,
  Wheat,
  Zap,
  Gem,
  Cpu,
  ArrowRight,
  Wallet,
} from "lucide-react";
import "./landing.css";

function Globe() {
  return (
    <div className="voyage" aria-hidden="true">
      <div className="planet">
        <div className="continents" />
      </div>
      <svg className="orbit" viewBox="0 0 500 500" fill="none">
        <ellipse
          cx="250"
          cy="250"
          rx="246"
          ry="89"
          transform="rotate(-28 250 250)"
          stroke="#fffece"
          strokeWidth="3"
          strokeDasharray="8 9"
        />
        <path
          d="M90 171 Q220 13 335 142 T396 322 Q204 481 128 358"
          stroke="#fff6ce"
          strokeWidth="3.5"
          strokeDasharray="8 9"
        />
        <g stroke="#79351e" strokeWidth="4" fill="#ffda55">
          {[
            [90, 171],
            [335, 142],
            [396, 322],
            [128, 358],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="8" />
          ))}
        </g>
      </svg>
      {[Wheat, Zap, Gem, Cpu].map((Icon, i) => (
        <span className={"cargo c" + i} key={i}>
          <Icon strokeWidth={2.6} />
        </span>
      ))}
      <div className="ship">
        <Ship size={48} strokeWidth={2.6} />
      </div>
    </div>
  );
}
export function Landing({
  login,
  guest,
  busy,
  error,
}: {
  login: (alias?: string) => Promise<void>;
  guest: (rooms: boolean) => void;
  busy: string;
  error: string;
}) {
  const [signup, setSignup] = useState(false),
    [alias, setAlias] = useState("");
  const valid =
    !!alias.trim() && new TextEncoder().encode(alias.trim()).length <= 32;
  return (
    <main className="landing">
      <div className="foam" aria-hidden="true" />
      <div className="mast">
        <span>
          <Compass /> SOLANA DEVNET
        </span>
        <button onClick={() => guest(true)}>
          Join or watch a room <ArrowRight size={16} />
        </button>
      </div>
      <div className="hero">
        <section className="pitch">
          <h1>
            <FlagTriangleRight fill="#fa5729" />
            TARRRIF
          </h1>
          <h2>Trade smart. Survive the storm.</h2>
          <p>
            Choose one of eight nations. Trade for supplies, defend your people
            and finish richer than your rivals.
          </p>
          {signup ? (
            <form
              className="paper enlist"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid && !busy) void login(alias.trim());
              }}
            >
              <label>
                Choose your captain name
                <input
                  autoFocus
                  maxLength={32}
                  placeholder="Your name"
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                />
              </label>
              <small>
                {alias.trim() && !valid
                  ? "Keep your name within 32 bytes."
                  : "Saved on this device for your Phantom wallet. You can edit it before joining."}
              </small>
              <div className="heroActions">
                <button className="gold" disabled={!valid || !!busy}>
                  Sign up with Phantom
                </button>
                <button
                  type="button"
                  className="back"
                  disabled={!!busy}
                  onClick={() => setSignup(false)}
                >
                  Back
                </button>
              </div>
            </form>
          ) : (
            <div className="heroActions">
              <button
                className="gold"
                disabled={!!busy}
                onClick={() => setSignup(true)}
              >
                Sign up <ArrowRight />
              </button>
              <button
                className="teal"
                disabled={!!busy}
                onClick={() => login()}
              >
                <Wallet /> Log in
              </button>
            </div>
          )}
          {busy ? (
            <p role="status">{busy}</p>
          ) : error ? (
            <p role="alert">
              {error}{" "}
              <a
                href="https://phantom.com/download"
                target="_blank"
                rel="noreferrer"
              >
                Get Phantom
              </a>
            </p>
          ) : (
            !signup && <small>Use your Phantom wallet on Solana Devnet.</small>
          )}
          <button
            disabled={!!busy}
            className="learn"
            onClick={() => guest(false)}
          >
            Explore the guide without a wallet
          </button>
        </section>
        <Globe />
      </div>
    </main>
  );
}
