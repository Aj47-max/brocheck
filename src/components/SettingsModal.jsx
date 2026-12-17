import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';

export function SettingsModal({ profile, onSave, onReset, onClose }) {
  const [name, setName] = useState(profile.name);
  const [monthlyBudget, setMonthlyBudget] = useState(String(profile.monthlyBudget));
  const [upiId, setUpiId] = useState(profile.upiId);

  function handleSubmit(e) {
    e.preventDefault();
    const budgetNum = Math.max(500, Number(monthlyBudget) || 8000);
    onSave({
      name: name.trim() || 'Bro',
      monthlyBudget: budgetNum,
      upiId: upiId.trim(),
    });
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>BroCheck Settings ⚙️</h3>
          <button type="button" className="close-x" onClick={onClose}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-form">
          <label>
            <span>Your Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav"
            />
          </label>
          <label>
            <span>Monthly Budget (₹)</span>
            <input
              type="number"
              min="500"
              inputMode="numeric"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
            />
          </label>
          <label>
            <span>Your UPI ID (for Split Pay Links)</span>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okaxis"
            />
          </label>
          <button type="submit" className="primary-cta">
            Save Changes ✅
          </button>
        </form>

        <button type="button" className="danger-outline-btn" onClick={onReset}>
          <RotateCcw size={14} /> Reset Demo Data
        </button>
      </div>
    </div>
  );
}
