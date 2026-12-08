"use client";

interface TesseraLogoProps {
    size?: number;
    className?: string;
}

export function TesseraLogo({ size = 28, className = "" }: TesseraLogoProps) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            aria-label="Tessera Logo"
        >
            <g transform="rotate(-45 50 50)">
                {/* Upper-left interlocking white tessera half */}
                <polygon
                    points="22,22 50,22 50,50 36,50 36,64 50,64 50,78 22,78"
                    fill="#fafafa"
                />
                {/* Lower-right cyan verification facet */}
                <polygon
                    points="50,64 78,64 78,78 50,78"
                    fill="#21d2ed"
                />
            </g>
        </svg>
    );
}