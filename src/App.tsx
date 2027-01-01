import { MotionConfig } from 'framer-motion';
import About from './components/About';
import Contact from './components/Contact';
import Footer from './components/Footer';
import GlobalNetwork from './components/GlobalNetwork';
import Hero from './components/Hero';
import Navbar from './components/Navbar';
import Services from './components/Services';
import Tracking from './components/Tracking';
import WhyChoose from './components/WhyChoose';
import { ThemeProvider } from './context/ThemeContext';
import Experience from './experience/Experience';
import { onNav } from './experience/store';

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <a href="#services" onClick={onNav} className="skip">Skip to services</a>
        <Navbar />
        <Experience />
        <main>
          <Hero />
          <About />
          <Services />
          <GlobalNetwork />
          <Tracking />
          <WhyChoose />
          <Contact />
        </main>
        <Footer />
      </MotionConfig>
    </ThemeProvider>
  );
}
