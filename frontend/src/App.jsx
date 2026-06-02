import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Users,
  ShoppingCart,
  Boxes,
} from "lucide-react";
import Dashboard from "./components/Dashboard.jsx";
import ProductManager from "./components/ProductManager.jsx";
import CustomerManager from "./components/CustomerManager.jsx";
import OrderManager from "./components/OrderManager.jsx";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/products", label: "Products", icon: Package },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/orders", label: "Orders", icon: ShoppingCart },
];

function NavItem({ to, label, icon: Icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200 ${
          isActive
            ? "bg-zinc-800/80 text-zinc-50"
            : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={`h-[18px] w-[18px] transition-colors ${
              isActive ? "text-indigo-400" : "text-zinc-500 group-hover:text-zinc-300"
            }`}
            strokeWidth={2}
          />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}

function Sidebar() {
  return (
    <>
      {/* Brand / logo */}
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-950/50">
          <Boxes className="h-5 w-5 text-white" strokeWidth={2} />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-zinc-50">Inventory</p>
          <p className="text-xs text-zinc-500">Order Management</p>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0">
        {NAV.map((item) => (
          <NavItem key={item.to} {...item} />
        ))}
      </nav>

      <div className="mt-auto hidden px-5 py-4 lg:block">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
          <p className="text-xs font-medium text-zinc-300">Production build</p>
          <p className="mt-0.5 text-xs text-zinc-500">
            FastAPI · PostgreSQL · React
          </p>
        </div>
      </div>
    </>
  );
}

export default function App() {
  return (
    <div className="min-h-screen bg-zinc-950 lg:flex">
      <aside className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-sm lg:flex lg:h-screen lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <Sidebar />
      </aside>

      <main className="flex-1 px-4 py-8 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/products" element={<ProductManager />} />
            <Route path="/customers" element={<CustomerManager />} />
            <Route path="/orders" element={<OrderManager />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

function NotFound() {
  return (
    <div className="card p-8 text-center">
      <h2 className="text-xl font-semibold text-zinc-100">Page not found</h2>
      <p className="mt-2 text-sm text-zinc-400">
        The page you are looking for does not exist.
      </p>
    </div>
  );
}
