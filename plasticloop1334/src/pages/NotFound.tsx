import { Link } from 'react-router-dom';
import { Recycle } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-bg px-4">
      <div className="card card-pad max-w-md text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-sage/15 text-sage">
          <Recycle className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-lg font-bold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-ink2">This link does not exist. It may have moved.</p>
        <Link to="/app" className="btn-primary mt-5">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
