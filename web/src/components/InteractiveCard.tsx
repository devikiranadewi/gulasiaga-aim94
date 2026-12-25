import React from "react";

interface InteractiveCardProps {
  as?: "div" | "button";
  className?: string;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  ariaLabel?: string;
  children: React.ReactNode;
}

export const InteractiveCard: React.FC<InteractiveCardProps> = ({
  as = "div",
  className = "",
  onClick,
  type = "button",
  ariaLabel,
  children,
}) => {
  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.style.setProperty("--mx", `${x}px`);
    e.currentTarget.style.setProperty("--my", `${y}px`);
  };

  if (as === "button") {
    return (
      <button
        type={type}
        onClick={onClick}
        aria-label={ariaLabel}
        onMouseMove={handleMouseMove}
        className={`gg-spotlight ${className}`}
      >
        {children}
      </button>
    );
  }

  return (
    <div onClick={onClick} onMouseMove={handleMouseMove} className={`gg-spotlight ${className}`}>
      {children}
    </div>
  );
};
