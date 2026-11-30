import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Power, Search } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import ProductFormModal from '../../components/products/ProductFormModal';
import {
  createOwnerProduct,
  deactivateOwnerProduct,
  getProducts,
  updateOwnerProduct,
} from '../../services/product.service';
import { formatINR } from '../../utils/currency';

export default function OwnerProductsPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getProducts({ includeInactive: true });
      setProducts(response.data.products || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (product) => {
    setEditingProduct(product);
    setModalOpen(true);
  };

  const handleSubmitForm = async (payload) => {
    setSubmitting(true);
    try {
      if (editingProduct) {
        await updateOwnerProduct(editingProduct._id, payload);
      } else {
        await createOwnerProduct(payload);
      }
      setModalOpen(false);
      setEditingProduct(null);
      await loadProducts();
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (product) => {
    setError('');
    try {
      if (product.status === 'active') {
        await deactivateOwnerProduct(product._id);
      } else {
        await updateOwnerProduct(product._id, { status: 'active' });
      }
      await loadProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      p.name.toLowerCase().includes(query) ||
      p.category.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  });

  return (
    <DashboardShell
      title="Product Management"
      description="Create beverages, configure INR price floors/caps, and control listing visibility."
      actions={
        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-market-blue hover:bg-blue-500 text-sm font-semibold text-white transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Beverage
        </button>
      }
    >
      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-market-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter products by name or category..."
            className="w-full rounded-lg bg-market-card border border-slate-800 focus:border-market-blue focus:outline-none pl-10 pr-4 py-2.5 text-sm text-market-text"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg bg-market-card border border-slate-800 focus:border-market-blue focus:outline-none px-4 py-2.5 text-sm text-market-text"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl bg-market-red/10 border border-market-red/30 p-4 text-sm text-red-300 mb-6">
          {error}
        </div>
      )}

      {/* Products Table */}
      <div className="bg-market-card border border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-market-bg/60 text-xs uppercase tracking-wider text-market-muted">
                <th className="py-3.5 px-5">Beverage</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Current</th>
                <th className="py-3.5 px-4">Bounds</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-market-muted">
                    Loading products...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-market-muted">
                    No matching products found. Click &ldquo;Add Beverage&rdquo; or run{' '}
                    <code className="font-mono text-market-blue">npm run seed:products</code>.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => (
                  <tr key={product._id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <ProductImage src={product.image} alt={product.name} className="h-11 w-11" />
                        <div>
                          <p className="font-semibold text-market-text">{product.name}</p>
                          <p className="text-xs text-market-muted line-clamp-1 max-w-xs">
                            {product.description}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-xs text-market-muted">{product.category}</td>
                    <td className="py-4 px-4 font-mono font-semibold text-market-text">
                      {formatINR(product.currentPrice)}
                    </td>
                    <td className="py-4 px-4 font-mono text-xs text-market-muted">
                      {formatINR(product.minPrice)} – {formatINR(product.maxPrice)}
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          product.status === 'active'
                            ? 'bg-market-green/10 text-market-green border-market-green/30'
                            : 'bg-market-red/10 text-market-red border-market-red/30'
                        }`}
                      >
                        {product.status}
                      </span>
                    </td>
                    <td className="py-4 px-5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(product)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-market-blue" />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStatus(product)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                            product.status === 'active'
                              ? 'bg-market-red/10 hover:bg-market-red/20 border-market-red/30 text-market-red'
                              : 'bg-market-green/10 hover:bg-market-green/20 border-market-green/30 text-market-green'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {product.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ProductFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingProduct(null);
        }}
        onSubmit={handleSubmitForm}
        initialProduct={editingProduct}
        submitting={submitting}
      />
    </DashboardShell>
  );
}
