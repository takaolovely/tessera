"use client";

import { useEffect } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

interface LightBeamProps {
    variant?: "hero" | "cta" | "card";
    tone?: "cyan" | "crimson" | "emerald";
    className?: string;
}

const TONE_MAP = {
    cyan: {
        primary: "rgba(33, 210, 237, 0.42)",
        secondary: "rgba(14, 165, 233, 0.30)",
        core: "rgba(165, 243, 252, 0.36)",
        shaft: "rgba(33, 210, 237, 0.24)",
        mote: "#67e8f9",
    },
    crimson: {
        primary: "rgba(239, 68, 68, 0.42)",
        secondary: "rgba(220, 38, 38, 0.28)",
        core: "rgba(252, 165, 165, 0.28)",
        shaft: "rgba(239, 68, 68, 0.22)",
        mote: "#fca5a5",
    },
    emerald: {
        primary: "rgba(16, 185, 129, 0.38)",
        secondary: "rgba(5, 150, 105, 0.26)",
        core: "rgba(110, 231, 183, 0.28)",
        shaft: "rgba(16, 185, 129, 0.22)",
        mote: "#6ee7b7",
    },
};

const SHAFTS = [
    { left: "12%", width: "9%", delay: 0, duration: 6.5, maxOp: 0.55 },
    { left: "24%", width: "13%", delay: 1.2, duration: 8.2, maxOp: 0.75 },
    { left: "38%", width: "11%", delay: 0.4, duration: 7.4, maxOp: 0.85 },
    { left: "48%", width: "16%", delay: 2.1, duration: 9.0, maxOp: 0.95 },
    { left: "62%", width: "12%", delay: 0.9, duration: 7.8, maxOp: 0.8 },
    { left: "74%", width: "11%", delay: 1.7, duration: 8.6, maxOp: 0.65 },
    { left: "84%", width: "8%", delay: 2.6, duration: 6.9, maxOp: 0.48 },
];

const MOTES = [
    { left: "18%", size: 2, delay: 0.2, duration: 6.2 },
    { left: "29%", size: 3, delay: 1.8, duration: 7.8 },
    { left: "37%", size: 2, delay: 3.1, duration: 5.9 },
    { left: "46%", size: 3, delay: 0.7, duration: 8.4 },
    { left: "53%", size: 2, delay: 2.4, duration: 6.7 },
    { left: "61%", size: 3, delay: 1.1, duration: 7.5 },
    { left: "70%", size: 2, delay: 3.8, duration: 6.4 },
    { left: "79%", size: 2, delay: 2.0, duration: 7.1 },
];

export function LightBeam({
    variant = "hero",
    tone = "cyan",
    className = "",
}: LightBeamProps) {
    const colors = TONE_MAP[tone];
    const rawX = useMotionValue(0);
    const smoothX = useSpring(rawX, { stiffness: 45, damping: 24 });

    useEffect(() => {
        if (variant !== "hero") return;
        const onMove = (e: MouseEvent) => {
            const normalized = (e.clientX / window.innerWidth - 0.5) * 90;
            rawX.set(normalized);
        };
        window.addEventListener("mousemove", onMove, { passive: true });
        return () => window.removeEventListener("mousemove", onMove);
    }, [rawX, variant]);

    return (
        <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
        >
            {/* Layer 1: Drifting volumetric radial blooms */}
            <motion.div
                style={{ x: variant === "hero" ? smoothX : 0 }}
                className="absolute inset-0"
            >
                <motion.div
                    animate={{
                        x: ["-7%", "7%", "-7%"],
                        scale: [1, 1.12, 1],
                        opacity: [0.75, 1, 0.75],
                    }}
                    transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute -bottom-[28%] left-1/2 h-[82%] w-[115%] -translate-x-1/2 rounded-full blur-[72px]"
                    style={{
                        background: `radial-gradient(ellipse at 50% 75%, ${colors.core} 0%, ${colors.primary} 36%, transparent 72%)`,
                    }}
                />
                <motion.div
                    animate={{
                        x: ["8%", "-9%", "8%"],
                        scale: [1.08, 0.94, 1.08],
                        opacity: [0.55, 0.85, 0.55],
                    }}
                    transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute -bottom-[20%] left-[25%] h-[70%] w-[75%] rounded-full blur-[90px]"
                    style={{
                        background: `radial-gradient(ellipse at 50% 80%, ${colors.secondary} 0%, transparent 68%)`,
                    }}
                />
            </motion.div>

            {/* Layer 2: Breathing vertical light shafts */}
            <div
                className="absolute inset-0"
                style={{
                    maskImage:
                        "radial-gradient(125% 95% at 50% 100%, #000 35%, rgba(0,0,0,0.45) 68%, transparent 100%)",
                    WebkitMaskImage:
                        "radial-gradient(125% 95% at 50% 100%, #000 35%, rgba(0,0,0,0.45) 68%, transparent 100%)",
                }}
            >
                {SHAFTS.map((shaft, idx) => (
                    <motion.div
                        key={idx}
                        initial={{ opacity: 0.25, scaleY: 0.82 }}
                        animate={{
                            opacity: [0.22, shaft.maxOp, 0.22],
                            scaleY: [0.82, 1.06, 0.82],
                            x: idx % 2 === 0 ? [-10, 14, -10] : [12, -12, 12],
                        }}
                        transition={{
                            duration: shaft.duration,
                            delay: shaft.delay,
                            repeat: Infinity,
                            ease: "easeInOut",
                        }}
                        className="absolute bottom-0 origin-bottom blur-[22px]"
                        style={{
                            left: shaft.left,
                            width: shaft.width,
                            height: variant === "card" ? "110%" : "92%",
                            background: `linear-gradient(to top, ${colors.core} 0%, ${colors.shaft} 42%, transparent 100%)`,
                        }}
                    />
                ))}

                {/* Layer 3: Subtle fluted glass ribbing */}
                <motion.div
                    animate={{ backgroundPositionX: ["0px", "28px"] }}
                    transition={{ duration: 9, repeat: Infinity, ease: "linear" }}
                    className="absolute inset-0 opacity-45 mix-blend-overlay"
                    style={{
                        backgroundImage:
                            "repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 14px)",
                    }}
                />
            </div>

            {/* Layer 4: Rising luminous motes (Hero & CTA only) */}
            {variant !== "card" && (
                <div className="absolute inset-0">
                    {MOTES.map((mote, i) => (
                        <motion.span
                            key={i}
                            initial={{ y: 20, opacity: 0 }}
                            animate={{
                                y: [-10, -210],
                                opacity: [0, 0.85, 0],
                            }}
                            transition={{
                                duration: mote.duration,
                                delay: mote.delay,
                                repeat: Infinity,
                                ease: "easeOut",
                            }}
                            className="absolute bottom-6 rounded-full"
                            style={{
                                left: mote.left,
                                width: mote.size,
                                height: mote.size,
                                backgroundColor: colors.mote,
                                boxShadow: `0 0 10px ${colors.mote}`,
                            }}
                        />
                    ))}
                </div>
            )}

            {/* Vignette edge melt into #0d0d0f */}
            <div
                className="absolute inset-0"
                style={{
                    background:
                        "radial-gradient(125% 75% at 50% 98%, transparent 45%, #0d0d0f 100%)",
                }}
            />
        </div>
    );
}