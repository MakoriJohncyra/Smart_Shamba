import { Link } from "react-router-dom";
import {
  Leaf,
  SearchX,
  ServerCrash,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const ERROR_CONTENT = {
  403: {
    title: "Access restricted",
    message:
      "Your current role does not have permission to access this resource.",
    icon: ShieldAlert,
  },
  404: {
    title: "Page not found",
    message:
      "The page you requested does not exist or may have been moved.",
    icon: SearchX,
  },
  500: {
    title: "Something went wrong",
    message:
      "We could not complete your request. Please try again shortly.",
    icon: ServerCrash,
  },
};

export default function ErrorPage({ status = 500 }) {
  const { user } = useAuth();

  const content = ERROR_CONTENT[status] || {
    title: "Unexpected error",
    message: "An unexpected error occurred. Please try again.",
    icon: ServerCrash,
  };

  const Icon = content.icon;

  return (
    <main className="auth-page">
      <section
        className="auth-card auth-error-card"
        aria-labelledby="error-page-title"
      >
        <div className="auth-brand">
          <div className="brand-icon">
            <Leaf size={28} />
          </div>

          <h1>Smart Shamba</h1>
          <p>Your herd's daily companion</p>
        </div>

        <div className="auth-heading auth-error-heading">
          <Icon
            size={34}
            color="#08752f"
            aria-hidden="true"
          />

          <span className="auth-error-code">{status}</span>

          <h2 id="error-page-title">{content.title}</h2>
          <p>
            {content.message}
            {status === 403 && user?.role
              ? ` Current role: ${user.role.replaceAll("_", " ")}.`
              : ""}
          </p>
        </div>

        <Link to="/dashboard" className="auth-back-link">
          Return to Dashboard
        </Link>

        {status === 403 && (
          <Link to="/login" className="auth-secondary-link">
            Sign in with a different account
          </Link>
        )}
      </section>
    </main>
  );
}