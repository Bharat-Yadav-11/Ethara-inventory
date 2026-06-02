import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  Users,
  ShoppingCart,
  AlertTriangle,
  RotateCw,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import client, { extractErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";

const LOW_STOCK_THRESHOLD = 10;

function StatCard({ label, value, icon: Icon, iconClass, ringClass }) {
  return (
    <div className="card p-5 transition-colors duration-200 hover:border-zinc-700">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-zinc-400">{label}</p>
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ring-inset ${ringClass}`}
        >
          <Icon className={`h-[18px] w-[18px] ${iconClass}`} strokeWidth={2} />
        </div>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-zinc-50">
        {value}
      </p>
    </div>
  );
}

export default function Dashboard() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [orders, setOrders] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, c, o] = await Promise.all([
        client.get("/products"),
        client.get("/customers"),
        client.get("/orders"),
      ]);
      setProducts(p.data);
      setCustomers(c.data);
      setOrders(o.data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const lowStock = products.filter((p) => p.quantity < LOW_STOCK_THRESHOLD);

  return (
    <div>
      <header className="mb-7 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Overview of your inventory and orders
          </p>
        </div>
        <button onClick={load} className="btn-secondary" disabled={loading}>
          <RotateCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Refreshing" : "Refresh"}
        </button>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Products"
          value={products.length}
          icon={Package}
          iconClass="text-indigo-400"
          ringClass="bg-indigo-500/10 ring-indigo-500/20"
        />
        <StatCard
          label="Total Customers"
          value={customers.length}
          icon={Users}
          iconClass="text-violet-400"
          ringClass="bg-violet-500/10 ring-violet-500/20"
        />
        <StatCard
          label="Total Orders"
          value={orders.length}
          icon={ShoppingCart}
          iconClass="text-emerald-400"
          ringClass="bg-emerald-500/10 ring-emerald-500/20"
        />
        <StatCard
          label={`Low Stock (< ${LOW_STOCK_THRESHOLD})`}
          value={lowStock.length}
          icon={AlertTriangle}
          iconClass="text-amber-500 drop-shadow-[0_0_6px_rgba(245,158,11,0.5)]"
          ringClass="bg-amber-500/10 ring-amber-500/20"
        />
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Low Stock Alerts
          </h2>
          <Link
            to="/products"
            className="inline-flex items-center gap-1 text-sm font-medium text-indigo-400 transition-colors hover:text-indigo-300"
          >
            Manage products
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {lowStock.length === 0 ? (
          <div className="card flex items-center gap-3 p-5 text-sm text-zinc-400">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            {loading
              ? "Loading inventory…"
              : "All products are sufficiently stocked."}
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-800">
                <thead>
                  <tr className="border-b border-zinc-800">
                    <th className="th">Product</th>
                    <th className="th">SKU</th>
                    <th className="th">Quantity</th>
                    <th className="th">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {lowStock.map((p) => (
                    <tr
                      key={p.id}
                      className="transition-colors hover:bg-zinc-800/50"
                    >
                      <td className="td font-medium text-zinc-100">{p.name}</td>
                      <td className="td font-mono text-xs text-zinc-400">
                        {p.sku}
                      </td>
                      <td className="td">{p.quantity}</td>
                      <td className="td">
                        {p.quantity === 0 ? (
                          <span className="badge bg-red-500/10 text-red-400 ring-red-500/20">
                            Out of stock
                          </span>
                        ) : (
                          <span className="badge bg-amber-500/10 text-amber-400 ring-amber-500/20">
                            Low
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
