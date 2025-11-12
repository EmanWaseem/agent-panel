import React, { useState, useEffect } from 'react';
import { Phone, PhoneOff, Clock, User, CheckCircle, LogOut, Plus, Trash2, FileText, PhoneCall, Lock, Eye, EyeOff } from 'lucide-react';

const API_URL = 'http://localhost:5000/api';

export default function AgentPanel() {
  const [token, setToken] = useState(localStorage.getItem('agentToken'));
  const [user, setUser] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  // 🆕 NEW - Phone unlock states
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [selectedCustomerForUnlock, setSelectedCustomerForUnlock] = useState(null);
  const [unlockedPhones, setUnlockedPhones] = useState({});
  
  // CALL SYSTEM STATES
  const [activeCall, setActiveCall] = useState(null);
  const [callStartTime, setCallStartTime] = useState(null);
  const [callDuration, setCallDuration] = useState(0);
  const [callNotes, setCallNotes] = useState('');
  const [callStatus, setCallStatus] = useState('ringing');
  
  const [invoiceForm, setInvoiceForm] = useState({
    invoiceDate: new Date().toISOString().split('T')[0],
    dueDate: '',
    items: [{
      itemName: '',
      quantity: 1,
      grossWeight: 0,
      netWeight: 0,
      packagingCost: 0,
      sellingPrice: 0,
      totalPrice: 0
    }],
    labourCost: 0,
    billingCost: 0,
    paidAmount: 0,
    notes: ''
  });

  // CALL TIMER
  useEffect(() => {
    let interval;
    if (callStatus === 'connected' && callStartTime) {
      interval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
        setCallDuration(elapsed);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [callStatus, callStartTime]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });
      const data = await res.json();
      if (res.ok && (data.user.role === 'agent' || data.user.role === 'sales')) {
        setToken(data.token);
        setUser(data.user);
        localStorage.setItem('agentToken', data.token);
      } else {
        alert('Agent/Sales access only!');
      }
    } catch (error) {
      alert('Login failed: ' + error.message);
    }
    setLoading(false);
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('agentToken');
  };

  useEffect(() => {
    if (token) {
      fetchCustomers();
      fetchItems();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const fetchCustomers = async (searchItem = '') => {
    try {
      const url = searchItem 
        ? `${API_URL}/customers/search?item=${encodeURIComponent(searchItem)}`
        : `${API_URL}/customers`;
      
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setCustomers(data);
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const fetchItems = async () => {
    try {
      const res = await fetch(`${API_URL}/items`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setItems(data);
    } catch (error) {
      console.error('Error:', error);
    }
  };

  // 🆕 NEW - Phone unlock function
  const handleUnlockPhone = async () => {
    if (!unlockPassword || !selectedCustomerForUnlock) return;
    
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/customers/unlock-phone/${selectedCustomerForUnlock}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ password: unlockPassword })
      });

      const data = await res.json();

      if (res.ok) {
        setUnlockedPhones({
          ...unlockedPhones,
          [selectedCustomerForUnlock]: data.phone
        });
        alert('✅ Phone number unlocked!');
        setShowPasswordModal(false);
        setUnlockPassword('');
        setSelectedCustomerForUnlock(null);
      } else {
        alert('❌ ' + data.message);
      }
    } catch (error) {
      alert('❌ Error: ' + error.message);
    }
    setLoading(false);
  };

  // CALL SYSTEM FUNCTIONS
  const handleInitiateCall = (customer) => {
    setActiveCall(customer);
    setCallStatus('ringing');
    setCallNotes('');
    setCallDuration(0);
    
    setTimeout(() => {
      setCallStatus('connected');
      setCallStartTime(Date.now());
    }, 2000);
  };

  const handleEndCall = async () => {
    if (!activeCall) return;

    setLoading(true);
    try {
      const extractedItems = callNotes
        .split(',')
        .map(item => item.trim())
        .filter(item => item.length > 0);

      const res = await fetch(`${API_URL}/calls/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          customerId: activeCall._id,
          duration: callDuration,
          status: 'completed',
          notes: callNotes,
          topItems: extractedItems,
          callDate: new Date()
        })
      });

      if (res.ok) {
        alert('✅ Call history saved successfully!');
        fetchCustomers();
      } else {
        alert('⚠️ Call ended but history save failed');
      }
    } catch (error) {
      alert('⚠️ Call ended: ' + error.message);
    }
    
    setActiveCall(null);
    setCallStatus('ringing');
    setCallStartTime(null);
    setCallDuration(0);
    setCallNotes('');
    setLoading(false);
  };

  const formatCallDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // INVOICE FUNCTIONS
  const addInvoiceItem = () => {
    setInvoiceForm({
      ...invoiceForm,
      items: [...invoiceForm.items, {
        itemName: '',
        quantity: 1,
        grossWeight: 0,
        netWeight: 0,
        packagingCost: 0,
        sellingPrice: 0,
        totalPrice: 0
      }]
    });
  };

  const removeInvoiceItem = (index) => {
    const newItems = invoiceForm.items.filter((_, i) => i !== index);
    setInvoiceForm({ ...invoiceForm, items: newItems });
  };

  const updateInvoiceItem = (index, field, value) => {
    const newItems = [...invoiceForm.items];
    newItems[index][field] = value;
    
    if (['quantity', 'sellingPrice', 'packagingCost'].includes(field)) {
      const item = newItems[index];
      item.totalPrice = (parseFloat(item.quantity) || 0) * (parseFloat(item.sellingPrice) || 0) + (parseFloat(item.packagingCost) || 0);
    }
    
    setInvoiceForm({ ...invoiceForm, items: newItems });
  };

  const selectItemFromInventory = (index, itemId) => {
    const selectedItem = items.find(i => i._id === itemId);
    if (selectedItem) {
      updateInvoiceItem(index, 'itemName', selectedItem.name);
      updateInvoiceItem(index, 'sellingPrice', selectedItem.basePrice);
    }
  };

  const calculateSubtotal = () => {
    return invoiceForm.items.reduce((sum, item) => sum + (parseFloat(item.totalPrice) || 0), 0);
  };

  const calculateTotal = () => {
    const subtotal = calculateSubtotal();
    const labour = parseFloat(invoiceForm.labourCost) || 0;
    const billing = parseFloat(invoiceForm.billingCost) || 0;
    return subtotal + labour + billing;
  };

  const calculateRemaining = () => {
    const total = calculateTotal();
    const paid = parseFloat(invoiceForm.paidAmount) || 0;
    return total - paid;
  };

  const handleCreateInvoice = async () => {
    if (!selectedCustomer) return;
    
    for (let item of invoiceForm.items) {
      if (!item.itemName || item.itemName.trim() === '') {
        alert('❌ Please enter item name for all items');
        return;
      }
      
      if (!item.quantity || item.quantity <= 0) {
        alert('❌ Please enter valid quantity for all items');
        return;
      }
      
      if (!item.sellingPrice || item.sellingPrice <= 0) {
        alert('❌ Please enter valid selling price for all items');
        return;
      }
    }
    
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/invoices/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          customerId: selectedCustomer._id,
          ...invoiceForm
        })
      });
      
      if (res.ok) {
        const data = await res.json();
        const commission = data.invoice.agentCommission;
        alert(
          `✅ Invoice created successfully!\n\n` +
          `Invoice #: ${data.invoice.invoiceNumber}\n` +
          `Total: PKR ${calculateTotal().toLocaleString('en-PK')}\n` +
          `Your Commission (0.2%): PKR ${commission.toFixed(2)}\n\n` +
          `Sent to manager for approval.`
        );
        setShowInvoice(false);
        setSelectedCustomer(null);
        setInvoiceForm({
          invoiceDate: new Date().toISOString().split('T')[0],
          dueDate: '',
          items: [{ 
            itemName: '', 
            quantity: 1, 
            grossWeight: 0, 
            netWeight: 0, 
            packagingCost: 0, 
            sellingPrice: 0, 
            totalPrice: 0 
          }],
          labourCost: 0,
          billingCost: 0,
          paidAmount: 0,
          notes: ''
        });
        fetchCustomers();
      } else {
        const data = await res.json();
        alert('❌ Error: ' + data.message);
      }
    } catch (error) {
      alert('❌ Error: ' + error.message);
    }
    setLoading(false);
  };

  // LOGIN SCREEN
  if (!token) {
    return (
      <div style={{ 
        minHeight: '100vh', 
        background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        padding: '20px',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      }}>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet" />
        <div className="card shadow-lg" style={{ maxWidth: '440px', width: '100%', borderRadius: '20px' }}>
          <div className="card-body p-5">
            <div className="text-center mb-4">
              <div style={{ 
                width: '80px', 
                height: '80px', 
                background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
                borderRadius: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 20px'
              }}>
                <Phone size={40} color="white" />
              </div>
              <h2 className="fw-bold mb-2">Agent Panel</h2>
              <p className="text-muted">Call Center Operations</p>
            </div>
            
            <form onSubmit={handleLogin}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Email Address</label>
                <input
                  type="email"
                  className="form-control form-control-lg"
                  style={{ borderRadius: '12px', padding: '12px 16px' }}
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({...loginForm, email: e.target.value})}
                  placeholder="agent@example.com"
                  required
                />
              </div>
              
              <div className="mb-4">
                <label className="form-label fw-semibold">Password</label>
                <input
                  type="password"
                  className="form-control form-control-lg"
                  style={{ borderRadius: '12px', padding: '12px 16px' }}
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                  placeholder="••••••••"
                  required
                />
              </div>
              
              <button 
                type="submit" 
                className="btn btn-lg w-100 text-white fw-semibold"
                style={{ 
                  background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
                  borderRadius: '12px',
                  padding: '14px',
                  border: 'none'
                }}
                disabled={loading}
              >
                {loading ? 'Logging in...' : 'Sign In'}
              </button>
            </form>

            <div className="text-center mt-4">
              <small className="text-muted">Demo: agent@test.com / agent123</small>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // MAIN DASHBOARD
  return (
    <div style={{ minHeight: '100vh', background: '#f8f9fc', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet" />
      
      {/* Header */}
      <nav className="navbar navbar-light bg-white shadow-sm" style={{ borderBottom: '2px solid #f0f0f0' }}>
        <div className="container-fluid px-4">
          <div className="d-flex align-items-center">
            <div style={{ 
              width: '48px', 
              height: '48px', 
              background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: '16px'
            }}>
              <Phone size={24} color="white" />
            </div>
            <div>
              <h5 className="mb-0 fw-bold">Agent Dashboard</h5>
              <small className="text-muted">Welcome, {user?.name}</small>
            </div>
          </div>
          <button 
            className="btn btn-danger d-flex align-items-center gap-2"
            style={{ borderRadius: '10px', padding: '10px 20px' }}
            onClick={handleLogout}
          >
            <LogOut size={18} /> Logout
          </button>
        </div>
      </nav>

      {/* 🆕 PASSWORD UNLOCK MODAL */}
      {showPasswordModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div className="card border-0 shadow-lg" style={{ maxWidth: '400px', width: '100%', borderRadius: '16px' }}>
            <div className="card-body p-4">
              <div className="text-center mb-4">
                <div style={{
                  width: '60px',
                  height: '60px',
                  background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px'
                }}>
                  <Lock size={30} color="white" />
                </div>
                <h5 className="fw-bold mb-2">Unlock Phone Number</h5>
                <p className="text-muted small">Enter password to view customer's phone</p>
              </div>

              <div className="mb-4">
                <label className="form-label fw-semibold">Password</label>
                <input
                  type="password"
                  className="form-control form-control-lg"
                  style={{ borderRadius: '10px' }}
                  placeholder="Enter unlock password..."
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') handleUnlockPhone();
                  }}
                />
              </div>

              <div className="d-flex gap-2">
                <button
                  className="btn btn-light w-50"
                  style={{ borderRadius: '10px' }}
                  onClick={() => {
                    setShowPasswordModal(false);
                    setUnlockPassword('');
                    setSelectedCustomerForUnlock(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-primary w-50"
                  style={{ borderRadius: '10px' }}
                  onClick={handleUnlockPhone}
                  disabled={loading || !unlockPassword}
                >
                  {loading ? 'Unlocking...' : 'Unlock'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CALL MODAL */}
      {activeCall && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div className="card border-0 shadow-lg" style={{ 
            maxWidth: '500px', 
            width: '100%', 
            borderRadius: '24px',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
          }}>
            <div className="card-body p-5 text-center text-white">
              <div className="mb-4">
                <div style={{
                  width: '120px',
                  height: '120px',
                  background: 'rgba(255,255,255,0.2)',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto',
                  animation: callStatus === 'ringing' ? 'pulse 1.5s infinite' : 'none'
                }}>
                  {callStatus === 'ringing' ? (
                    <PhoneCall size={60} />
                  ) : (
                    <Phone size={60} />
                  )}
                </div>
              </div>

              <h3 className="fw-bold mb-2">{activeCall.name}</h3>
              <p className="mb-1 opacity-75">📱 ****hidden**** (White Glove System)</p>
              <p className="mb-4 opacity-75">📍 {activeCall.city || 'N/A'}</p>

              {callStatus === 'ringing' && (
                <div className="badge bg-warning text-dark px-4 py-2 mb-3" style={{ fontSize: '16px' }}>
                  <Clock size={18} className="me-2" />
                  Ringing...
                </div>
              )}
              
              {callStatus === 'connected' && (
                <div>
                  <div className="badge bg-success px-4 py-2 mb-3" style={{ fontSize: '16px' }}>
                    <PhoneCall size={18} className="me-2" />
                    Connected
                  </div>
                  <h2 className="fw-bold mb-4">{formatCallDuration(callDuration)}</h2>
                  
                  <div className="mb-4">
                    <label className="form-label text-white mb-2 fw-semibold">📝 Add Call Notes</label>
                    <small className="d-block text-white mb-2 opacity-75">
                      💡 Tip: Ask "What are your top-selling items?" and enter comma-separated (e.g., badam, pista, kaju)
                    </small>
                    <textarea
                      className="form-control"
                      rows="4"
                      placeholder="Enter top items: badam, pista, kaju..."
                      value={callNotes}
                      onChange={(e) => setCallNotes(e.target.value)}
                      style={{ 
                        borderRadius: '12px', 
                        background: 'rgba(255,255,255,0.9)',
                        border: 'none',
                        fontSize: '14px'
                      }}
                    />
                  </div>

                  <button
                    onClick={handleEndCall}
                    disabled={loading}
                    className="btn btn-danger btn-lg d-flex align-items-center justify-content-center gap-2 w-100"
                    style={{ borderRadius: '12px', padding: '16px' }}
                  >
                    <PhoneOff size={24} />
                    {loading ? 'Saving...' : 'End Call & Save History'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="container-fluid px-4 py-4">
        {/* INVOICE FORM */}
        {showInvoice && selectedCustomer && (
          <div className="card border-0 shadow-lg mb-4" style={{ borderRadius: '16px' }}>
            <div className="card-header text-white" 
                 style={{ 
                   borderRadius: '16px 16px 0 0', 
                   background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
                   padding: '20px'
                 }}>
              <div className="d-flex justify-content-between align-items-center">
                <h5 className="mb-0 fw-bold">
                  <FileText size={24} className="me-2" />
                  Create Quick Invoice
                </h5>
                <button 
                  className="btn btn-sm btn-light"
                  style={{ borderRadius: '8px' }}
                  onClick={() => {
                    setShowInvoice(false);
                    setSelectedCustomer(null);
                  }}
                >
                  Close
                </button>
              </div>
            </div>
            
            <div className="card-body p-4">
              {/* Customer Info */}
              <div className="row mb-4">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Customer Name</label>
                  <input
                    type="text"
                    className="form-control"
                    style={{ borderRadius: '10px', padding: '12px' }}
                    value={selectedCustomer.name}
                    readOnly
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Broker Name (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    style={{ borderRadius: '10px', padding: '12px' }}
                    placeholder="Enter broker name"
                  />
                </div>
              </div>

              {/* Dates */}
              <div className="row mb-4">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Invoice Date</label>
                  <input
                    type="date"
                    className="form-control"
                    style={{ borderRadius: '10px', padding: '12px' }}
                    value={invoiceForm.invoiceDate}
                    onChange={(e) => setInvoiceForm({...invoiceForm, invoiceDate: e.target.value})}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Due Date (Optional)</label>
                  <input
                    type="date"
                    className="form-control"
                    style={{ borderRadius: '10px', padding: '12px' }}
                    value={invoiceForm.dueDate}
                    onChange={(e) => setInvoiceForm({...invoiceForm, dueDate: e.target.value})}
                  />
                </div>
              </div>

              {/* Items Section */}
              <div className="mb-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="fw-bold mb-0">Items</h6>
                  <button
                    className="btn btn-sm btn-success"
                    style={{ borderRadius: '8px' }}
                    onClick={addInvoiceItem}
                  >
                    Add Item
                  </button>
                </div>

                {invoiceForm.items.map((item, index) => (
                  <div key={index} className="card mb-3" style={{ borderRadius: '12px', border: '1px solid #e0e0e0' }}>
                    <div className="card-body p-3">
                      <div className="row g-3">
                        {/* Item Name */}
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Item *</label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Enter item name..."
                            value={item.itemName}
                            onChange={(e) => updateInvoiceItem(index, 'itemName', e.target.value)}
                            style={{ borderRadius: '8px' }}
                          />
                        </div>

                        {/* Select from Inventory */}
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Or Select from Inventory</label>
                          <select
                            className="form-select form-select-sm"
                            style={{ borderRadius: '8px' }}
                            onChange={(e) => {
                              if (e.target.value) {
                                selectItemFromInventory(index, e.target.value);
                              }
                            }}
                          >
                            <option value="">-- Select Item --</option>
                            {items.map((invItem) => (
                              <option key={invItem._id} value={invItem._id}>
                                {invItem.name} (Stock: {invItem.stock})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Quantity */}
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Quantity *</label>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.quantity}
                            onChange={(e) => updateInvoiceItem(index, 'quantity', e.target.value)}
                            min="0.01"
                            step="0.01"
                            style={{ borderRadius: '8px' }}
                          />
                        </div>

                        {/* Gross Weight */}
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Gross Weight (kg)</label>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.grossWeight}
                            onChange={(e) => updateInvoiceItem(index, 'grossWeight', e.target.value)}
                            min="0"
                            step="0.01"
                            style={{ borderRadius: '8px' }}
                          />
                        </div>

                        {/* Net Weight */}
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Net Weight (kg)</label>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.netWeight}
                            onChange={(e) => updateInvoiceItem(index, 'netWeight', e.target.value)}
                            min="0"
                            step="0.01"
                            style={{ borderRadius: '8px' }}
                          />
                        </div>

                        {/* Packaging Cost */}
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Packaging Cost (PKR)</label>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.packagingCost}
                            onChange={(e) => updateInvoiceItem(index, 'packagingCost', e.target.value)}
                            min="0"
                            step="0.01"
                            style={{ borderRadius: '8px' }}
                          />
                        </div>

                        {/* Selling Price */}
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Selling Price/kg (PKR) *</label>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.sellingPrice}
                            onChange={(e) => updateInvoiceItem(index, 'sellingPrice', e.target.value)}
                            min="0"
                            step="0.01"
                            style={{ borderRadius: '8px' }}
                          />
                        </div>

                        {/* Total Price */}
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Total Price (PKR)</label>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={item.totalPrice.toFixed(2)}
                            readOnly
                            style={{ borderRadius: '8px', background: '#f0f0f0', fontWeight: '600' }}
                          />
                        </div>
                      </div>

                      {/* Delete Button */}
                      {invoiceForm.items.length > 1 && (
                        <button
                          className="btn btn-sm btn-danger mt-3"
                          style={{ borderRadius: '8px' }}
                          onClick={() => removeInvoiceItem(index)}
                        >
                          <Trash2 size={14} className="me-1" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Invoice Summary */}
              <div className="card mb-4" style={{ borderRadius: '12px', border: '1px solid #e0e0e0' }}>
                <div className="card-body p-3">
                  <h6 className="fw-bold mb-3">Invoice Summary</h6>
                  
                  <div className="row g-3 mb-3">
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Labour/Transport Cost (PKR)</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={invoiceForm.labourCost}
                        onChange={(e) => setInvoiceForm({...invoiceForm, labourCost: e.target.value})}
                        min="0"
                        step="0.01"
                        style={{ borderRadius: '8px' }}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Billing Cost (PKR) (Optional)</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={invoiceForm.billingCost}
                        onChange={(e) => setInvoiceForm({...invoiceForm, billingCost: e.target.value})}
                        min="0"
                        step="0.01"
                        style={{ borderRadius: '8px' }}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Paid Amount (PKR)</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={invoiceForm.paidAmount}
                        onChange={(e) => setInvoiceForm({...invoiceForm, paidAmount: e.target.value})}
                        min="0"
                        step="0.01"
                        style={{ borderRadius: '8px' }}
                      />
                    </div>
                  </div>

                  <div style={{ borderTop: '2px solid #e0e0e0', paddingTop: '16px' }}>
                    <div className="d-flex justify-content-between mb-2">
                      <span>Subtotal:</span>
                      <strong>PKR {calculateSubtotal().toFixed(2)}</strong>
                    </div>
                    <div className="d-flex justify-content-between mb-2">
                      <span>Labour/Transport:</span>
                      <strong>PKR {(parseFloat(invoiceForm.labourCost) || 0).toFixed(2)}</strong>
                    </div>
                    <div className="d-flex justify-content-between mb-2">
                      <span>Billing Cost:</span>
                      <strong>PKR {(parseFloat(invoiceForm.billingCost) || 0).toFixed(2)}</strong>
                    </div>
                    <div className="d-flex justify-content-between mb-2" style={{ fontSize: '18px', color: '#28a745' }}>
                      <span className="fw-bold">Total:</span>
                      <strong>PKR {calculateTotal().toFixed(2)}</strong>
                    </div>
                    <div className="d-flex justify-content-between mb-2">
                      <span>Paid Amount:</span>
                      <strong>PKR {(parseFloat(invoiceForm.paidAmount) || 0).toFixed(2)}</strong>
                    </div>
                    <div className="d-flex justify-content-between" style={{ fontSize: '18px', color: '#dc3545' }}>
                      <span className="fw-bold">Remaining Amount:</span>
                      <strong>PKR {calculateRemaining().toFixed(2)}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Remarks */}
              <div className="mb-4">
                <label className="form-label fw-semibold">Remarks (Optional)</label>
                <textarea
                  className="form-control"
                  style={{ borderRadius: '10px' }}
                  rows="3"
                  value={invoiceForm.notes}
                  onChange={(e) => setInvoiceForm({...invoiceForm, notes: e.target.value})}
                  placeholder="Enter any additional remarks or notes for this invoice..."
                />
              </div>

              {/* Create Invoice Button */}
              <div className="d-grid gap-2">
                <button
                  className="btn btn-success btn-lg fw-semibold"
                  style={{ borderRadius: '10px', padding: '14px' }}
                  onClick={handleCreateInvoice}
                  disabled={loading}
                >
                  <CheckCircle size={20} className="me-2" />
                  {loading ? 'Creating Invoice...' : 'Save Invoice'}
                </button>
                <small className="text-muted text-center">
                  💰 You will earn 0.2% commission (PKR {(calculateTotal() * 0.002).toFixed(2)}) on manager approval
                </small>
              </div>
            </div>
          </div>
        )}

        {/* CUSTOMER LIST */}
        <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
          <div className="card-body p-4">
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h4 className="mb-0 fw-bold">
                <User size={28} className="me-2" style={{ verticalAlign: 'middle' }} />
                Your Customers ({customers.length})
              </h4>
            </div>
            
            {/* SEARCH BAR */}
            <div className="mb-4">
              <div className="input-group input-group-lg">
                <span className="input-group-text bg-white" style={{ borderRadius: '12px 0 0 12px', border: '2px solid #e0e0e0', borderRight: 'none' }}>
                  🔍
                </span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search customers by top items (e.g., badam, kaju, pista)..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (e.target.value.trim()) {
                      fetchCustomers(e.target.value.trim());
                    } else {
                      fetchCustomers();
                    }
                  }}
                  style={{ 
                    borderRadius: '0 12px 12px 0', 
                    border: '2px solid #e0e0e0',
                    borderLeft: 'none',
                    fontSize: '15px',
                    padding: '12px 16px'
                  }}
                />
                {searchQuery && (
                  <button
                    className="btn btn-light"
                    style={{ borderRadius: '0 12px 12px 0', marginLeft: '-1px' }}
                    onClick={() => {
                      setSearchQuery('');
                      fetchCustomers();
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
              {searchQuery && (
                <small className="text-muted mt-2 d-block">
                  🔍 Showing customers with item: <strong>{searchQuery}</strong>
                </small>
              )}
            </div>
            
            {customers.length === 0 ? (
              <div className="text-center py-5">
                <User size={64} className="text-muted mb-3" />
                <h5 className="text-muted">No customers {searchQuery ? 'found with this item' : 'assigned yet'}</h5>
                <p className="text-muted">
                  {searchQuery ? 'Try searching for a different item' : 'Customers will appear here when admin assigns them to you'}
                </p>
              </div>
            ) : (
              <div className="row g-3">
                {customers.map((customer) => (
                  <div key={customer._id} className="col-md-6">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '12px' }}>
                      <div className="card-body p-3">
                        <div className="d-flex justify-content-between mb-3">
                          <div className="d-flex align-items-center gap-2">
                            <div style={{
                              width: '48px',
                              height: '48px',
                              borderRadius: '10px',
                              background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'white',
                              fontSize: '20px',
                              fontWeight: 'bold'
                            }}>
                              {customer.name.charAt(0)}
                            </div>
                            <div>
                              <div className="fw-bold">{customer.name}</div>
                              <span className={`badge badge-sm ${
                                customer.status === 'pending' ? 'bg-secondary' :
                                customer.status === 'called_once' ? 'bg-info' :
                                customer.status === 'interested' ? 'bg-warning' :
                                customer.status === 'confirmed' ? 'bg-success' :
                                'bg-danger'
                              }`}
                              style={{ fontSize: '10px' }}>
                                {customer.status}
                              </span>
                            </div>
                          </div>
                        </div>
                        
                        <div className="mb-3 text-muted small">
                          {/* Phone Display with Unlock */}
                          <div className="d-flex align-items-center justify-content-between">
                            <span>
                              📱 {unlockedPhones[customer._id] || customer.maskedPhone || '****hidden****'}
                            </span>
                            {!unlockedPhones[customer._id] && (
                              <button
                                className="btn btn-sm btn-outline-primary"
                                style={{ borderRadius: '6px', padding: '2px 8px', fontSize: '11px' }}
                                onClick={() => {
                                  setSelectedCustomerForUnlock(customer._id);
                                  setShowPasswordModal(true);
                                }}
                              >
                                <Lock size={12} className="me-1" />
                                Unlock
                              </button>
                            )}
                          </div>
                          <div>📍 {customer.city || 'No city'}</div>
                          
                          {/* TOP ITEMS DISPLAY */}
                          {customer.topItems && customer.topItems.length > 0 && (
                            <div className="mt-2">
                              <div className="fw-semibold text-success mb-1">🏆 Top Items:</div>
                              <div className="d-flex flex-wrap gap-1">
                                {customer.topItems.map((item, idx) => (
                                  <span 
                                    key={idx}
                                    className="badge bg-success-subtle text-success"
                                    style={{ fontSize: '11px', padding: '4px 8px', fontWeight: '500' }}
                                  >
                                    {item}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          
                          {customer.notes && (
                            <div className="mt-2 fst-italic">💬 {customer.notes}</div>
                          )}
                        </div>

                        {/* BUTTONS: CALL, UNLOCK, INVOICE */}
                        <div className="row g-2">
                          <div className="col-4">
                            <button
                              onClick={() => handleInitiateCall(customer)}
                              disabled={activeCall !== null}
                              className="btn btn-success w-100 d-flex align-items-center justify-content-center gap-1"
                              style={{ borderRadius: '8px', padding: '8px', fontSize: '13px' }}
                            >
                              <Phone size={14} />
                              Call
                            </button>
                          </div>
                          <div className="col-4">
                            <button
                              onClick={() => {
                                setSelectedCustomerForUnlock(customer._id);
                                setShowPasswordModal(true);
                              }}
                              className="btn btn-warning w-100 d-flex align-items-center justify-content-center gap-1"
                              style={{ borderRadius: '8px', padding: '8px', fontSize: '13px' }}
                            >
                              <Lock size={14} />
                              {unlockedPhones[customer._id] ? 'Locked' : 'Unlock'}
                            </button>
                          </div>
                          <div className="col-4">
                            <button
                              onClick={() => {
                                setSelectedCustomer(customer);
                                setShowInvoice(true);
                              }}
                              className="btn btn-primary w-100 d-flex align-items-center justify-content-center gap-1"
                              style={{ borderRadius: '8px', padding: '8px', fontSize: '13px' }}
                            >
                              <FileText size={14} />
                              Invoice
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CSS Animation */}
      <style>{`
        @keyframes pulse {
          0%, 100% {
            transform: scale(1);
            opacity: 1;
          }
          50% {
            transform: scale(1.1);
            opacity: 0.8;
          }
        }
      `}</style>
    </div>
  );
}
