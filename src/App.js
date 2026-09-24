"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import Header from "./components/Header";
import BlackInfoContainer from "./components/BlackInfoContainer";
import HowIdoIt from "./components/HowIdoIt";
import Skills from "./components/Skills";
import Projects from "./components/Projects";
import Contact from "./components/Contact";
import Footer from "./components/Footer";

// --------------------------------
function App() {
  useEffect(() => {
    const lenis = new Lenis({ autoRaf: true });
    return () => lenis.destroy();
  }, []);

  return (
    <>
      <Header />

      <BlackInfoContainer />
      <HowIdoIt />
      <Skills />
      <Projects />
      <Contact />
      <Footer />
    </>
  );
}

export default App;
