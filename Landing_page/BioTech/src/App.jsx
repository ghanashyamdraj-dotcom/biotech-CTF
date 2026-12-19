import Hero from './components/Hero.jsx';
import RegistrationForm from './components/RegistrationForm.jsx';
import DNAHelix from './components/DNAHelix.jsx';
import MolecularBackground from './components/MolecularBackground.jsx';
import CustomCursor from './components/CustomCursor.jsx';

export default function App() {
  return (
    <div id="top" className="stage-atmosphere single-viewport-shell relative min-h-screen w-full text-[#E5F4F0]">
      <CustomCursor />

      {/* Layer 0: Cursor-reactive molecular network (predominantly right side) */}
      <MolecularBackground />

      {/* Layer 1: Real procedural 3D B-DNA double helix (predominantly left side) */}
      <DNAHelix />

      {/* Layer 10: Foreground semantic UI */}
      <div className="relative z-10 flex min-h-screen flex-col lg:min-h-0 lg:flex-1">
        <main className="flex flex-1 items-center justify-center px-5 py-6 sm:px-8 lg:px-12 lg:py-4">
          <div className="w-full max-w-[680px]">
            <Hero />
            <RegistrationForm />
          </div>
        </main>
      </div>
    </div>
  );
}
