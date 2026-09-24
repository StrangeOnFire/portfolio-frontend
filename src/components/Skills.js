"use client";

import React, { useEffect, useRef, useState } from "react";
import "../css/skills.css";
import { motion, useScroll, useTransform } from "framer-motion";
import { skills } from "../data/content";

// --------------------------------------------------
export default function Skills() {
  const ref = useRef();
  const containerRef = useRef();
  const [slideTo, setSlideTo] = useState("0px");
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["0.25 1", "1 1"],
  });

  // Slide far enough that the last card ends ~8.6vw from the right edge
  // (124px at 1440px wide, where the old fixed -2100px landed).
  useEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      if (!container) return;
      const lastCardRight = Math.max(
        ...[...container.querySelectorAll(".skills-card")].map(
          (card) => card.offsetLeft + card.offsetWidth
        )
      );
      const viewport = document.documentElement.clientWidth;
      const distance = viewport * 0.914 - container.offsetLeft - lastCardRight;
      setSlideTo(`${Math.min(0, Math.round(distance))}px`);
    };
    measure();
    document.fonts.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const x = useTransform(scrollYProgress, [0.25, 1], ["0px", slideTo]);

  return (
    <>
      <motion.div className="skills bg-green" ref={ref}>
        <motion.div
          className="skills-container"
          style={{ x }}
          ref={containerRef}
        >
          <div className="skills-heading">
            <h1 className="bold gray">SKILLS</h1>
          </div>

          <div className="skills-showcase">
            <div className="skills-skills">
              <h3 className="gray">SKILLS</h3>
              <h3 className="gray">SKILLS</h3>
              <h3 className="gray">SKILLS</h3>
            </div>
            <div className="skills-card-container">
              {skills.skillsetOne.map((element, idx) => {
                return (
                  <div className="bg-gray skills-card" key={idx}>
                    <h2 className="bold green">{element}</h2>
                  </div>
                );
              })}
            </div>

            <div className="skills-card-container">
              {skills.skillsetTwo.map((element, idx) => {
                return (
                  <div className="bg-gray skills-card" key={idx}>
                    <h2 className="bold green">{element}</h2>
                  </div>
                );
              })}
            </div>

            <div className="skills-card-container">
              {skills.skillsetThree.map((element, idx) => {
                return (
                  <div className="bg-gray skills-card" key={idx}>
                    <h2 className="bold green">{element}</h2>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </>
  );
}
