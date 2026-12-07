import { useState } from 'react';

// Accepts watch?v=, youtu.be/, /embed/ and /shorts/ links.
const getYouTubeId = (url) => {
  const match = url?.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/)([\w-]{11})/);
  return match ? match[1] : null;
};

const ExerciseVideo = ({ url, title, open, onToggle }) => {
  // Keeps the iframe in the DOM until the close animation finishes, then unmounts it to stop playback.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const videoId = getYouTubeId(url);
  if (!videoId) return null;

  const handleTransitionEnd = (e) => {
    if (e.target === e.currentTarget && !open) setMounted(false);
  };

  return (
    <div className="w-full max-w-md flex flex-col items-center">
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center gap-1.5 text-brand-500 hover:text-brand-100 text-sm font-medium transition-colors"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className={`w-4 h-4 transition-transform duration-300 motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M8 5v14l11-7z" />
        </svg>
        {open ? 'Hide video' : 'Show how to do it'}
      </button>

      {/* Grid rows 0fr -> 1fr animates the height to the player's natural size */}
      <div
        onTransitionEnd={handleTransitionEnd}
        className={`grid w-full transition-all duration-300 ease-out motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr] opacity-100 mt-3' : 'grid-rows-[0fr] opacity-0 mt-0'
        }`}
      >
        <div className="overflow-hidden min-h-0">
          <div
            className={`aspect-video w-full rounded-xl overflow-hidden bg-dark-800 origin-top transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none ${
              open ? 'scale-100' : 'scale-90'
            }`}
          >
            {mounted && (
              <iframe
                className="w-full h-full"
                src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`}
                title={`How to: ${title}`}
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                loading="lazy"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExerciseVideo;
