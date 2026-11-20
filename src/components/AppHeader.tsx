export default function AppHeader() {
  return (
    <header className="border-b border-forge-border/50 bg-forge-bg/80 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-forge-accent to-forge-accent-dim flex items-center justify-center text-forge-bg font-bold text-lg">
            ⚒
          </div>
          <div>
            <h1 className="font-display text-lg tracking-wider text-forge-text">
              Character Forge
            </h1>
            <p className="text-[10px] text-forge-muted font-body tracking-wider uppercase">
              AI Equipment Integration
            </p>
          </div>
        </div>
        <span className="text-xs text-forge-muted/40 font-body hidden sm:block">
          Powered by FLUX on fal.ai
        </span>
      </div>
    </header>
  );
}
