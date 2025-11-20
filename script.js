// Cart state (stored in localStorage for persistence across pages)
let cart = JSON.parse(localStorage.getItem('cart')) || [];
let currentEditingProduct = null;

// Save cart to localStorage
function saveCart() {
    localStorage.setItem('cart', JSON.stringify(cart));
}

// Update cart count
function updateCartCount() {
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    const cartCountElements = document.querySelectorAll('.cart-count');
    cartCountElements.forEach(el => el.textContent = totalItems);
}

// Load products from Firebase Realtime Database
function loadProducts() {
    const productList = document.getElementById('productList');
    if (!productList) return;
    
    productList.innerHTML = '<p style="grid-column: 1/-1; text-align: center; padding: 32px;">Loading products...</p>';

    db.ref('products').once('value')
        .then((snapshot) => {
            productList.innerHTML = '';
            const products = snapshot.val();
            
            if (!products) {
                productList.innerHTML = '<div class="empty-state" style="grid-column: 1/-1;"><h3>No products available</h3><p>Add products from the Admin panel</p></div>';
                return;
            }

            Object.keys(products).forEach((key) => {
                const product = products[key];
                product.id = key;
                const productCard = createProductCard(product);
                productList.innerHTML += productCard;
            });
        })
        .catch((error) => {
            console.error('Error loading products:', error);
            productList.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--color-error);">Error loading products. Check console.</p>';
        });
}

// Create product card HTML
function createProductCard(product) {
    const discount = product.price && product.offer ? 
        Math.round(((product.price - product.offer) / product.price) * 100) : 0;

    return `
        <div class="product-card">
            <img src="${product.image || 'https://via.placeholder.com/300x220?text=No+Image'}" 
                 alt="${product.name}" 
                 class="product-image"
                 onerror="this.src='https://via.placeholder.com/300x220?text=Image+Not+Found'">
            <div class="product-info">
                <h3 class="product-name">${product.name}</h3>
                <p class="product-description">${product.description}</p>
                <div class="product-price-row">
                    <span class="product-price">₹${product.offer || product.price}</span>
                    ${product.offer && product.price > product.offer ? 
                        `<span class="product-original-price">₹${product.price}</span>
                        <span class="product-offer">${discount}% OFF</span>` : ''}
                </div>
                <p class="product-stock">Stock: ${product.stock || 0} units</p>
                <button class="btn btn-primary" style="width: 100%;" 
                        onclick='addToCart(${JSON.stringify(product).replace(/'/g, "&apos;")})'>
                    Add to Cart
                </button>
            </div>
        </div>
    `;
}

// Add to cart
function addToCart(product) {
    const existingItem = cart.find(item => item.id === product.id);
    
    if (existingItem) {
        if (existingItem.quantity < product.stock) {
            existingItem.quantity++;
        } else {
            alert('Cannot add more items. Stock limit reached.');
            return;
        }
    } else {
        cart.push({
            ...product,
            quantity: 1
        });
    }

    saveCart();
    updateCartCount();
    showNotification('Product added to cart!');
}

// Render cart
function renderCart() {
    const cartItems = document.getElementById('cartItems');
    const cartSummary = document.getElementById('cartSummary');
    
    if (!cartItems || !cartSummary) return;

    if (cart.length === 0) {
        cartItems.innerHTML = '<div class="empty-state"><h3>Your cart is empty</h3><p>Add some products to get started</p></div>';
        cartSummary.style.display = 'none';
        return;
    }

    cartItems.innerHTML = cart.map(item => `
        <div class="cart-item">
            <img src="${item.image || 'https://via.placeholder.com/100'}" 
                 alt="${item.name}" 
                 class="cart-item-image"
                 onerror="this.src='https://via.placeholder.com/100'">
            <div class="cart-item-details">
                <h3 class="cart-item-name">${item.name}</h3>
                <p class="cart-item-price">₹${item.offer || item.price} each</p>
                <div class="cart-item-controls">
                    <div class="quantity-control">
                        <button class="quantity-btn" onclick="updateQuantity('${item.id}', -1)">−</button>
                        <span class="quantity-value">${item.quantity}</span>
                        <button class="quantity-btn" onclick="updateQuantity('${item.id}', 1)">+</button>
                    </div>
                    <button class="btn btn-secondary" onclick="removeFromCart('${item.id}')">Remove</button>
                </div>
            </div>
            <div style="text-align: right;">
                <p style="font-size: var(--font-size-xl); font-weight: var(--font-weight-bold);">
                    ₹${(item.offer || item.price) * item.quantity}
                </p>
            </div>
        </div>
    `).join('');

    const subtotal = cart.reduce((sum, item) => sum + (item.offer || item.price) * item.quantity, 0);
    document.getElementById('subtotal').textContent = `₹${subtotal}`;
    document.getElementById('total').textContent = `₹${subtotal}`;
    cartSummary.style.display = 'block';
}

// Update quantity
function updateQuantity(productId, change) {
    const item = cart.find(i => i.id === productId);
    if (!item) return;

    const newQuantity = item.quantity + change;

    if (newQuantity <= 0) {
        removeFromCart(productId);
        return;
    }

    if (newQuantity > item.stock) {
        alert('Cannot add more items. Stock limit reached.');
        return;
    }

    item.quantity = newQuantity;
    saveCart();
    updateCartCount();
    renderCart();
}

// Remove from cart
function removeFromCart(productId) {
    cart = cart.filter(item => item.id !== productId);
    saveCart();
    updateCartCount();
    renderCart();
}

// Checkout
function checkout() {
    if (cart.length === 0) {
        alert('Your cart is empty!');
        return;
    }

    const customerName = document.getElementById('customerName').value;
    const customerPhone = document.getElementById('customerPhone').value;
    const customerAddress = document.getElementById('customerAddress').value;
    const paymentMethod = document.getElementById('paymentMethod').value;

    if (!customerName || !customerPhone || !customerAddress) {
        alert('Please fill in all delivery details!');
        return;
    }

    const total = cart.reduce((sum, item) => sum + (item.offer || item.price) * item.quantity, 0);
    const orderId = 'ORD-' + Date.now();

    const orderData = {
        orderId: orderId,
        customerName: customerName,
        phone: customerPhone,
        address: customerAddress,
        items: cart.map(item => ({
            productId: item.id,
            name: item.name,
            price: item.offer || item.price,
            quantity: item.quantity,
            image: item.image
        })),
        total: total,
        paymentMethod: paymentMethod,
        paymentStatus: paymentMethod === 'COD' ? 'Pending' : 'Pending',
        orderStatus: 'Pending',
        timestamp: Date.now()
    };

    if (paymentMethod === 'Online') {
        // Razorpay payment
        const options = {
            key: RAZORPAY_KEY,
            amount: total * 100,
            currency: 'INR',
            name: 'My eCommerce Store',
            description: 'Order Payment',
            handler: function (response) {
                orderData.paymentStatus = 'Paid';
                orderData.razorpayPaymentId = response.razorpay_payment_id;
                placeOrder(orderData);
            },
            prefill: {
                name: customerName,
                contact: customerPhone
            },
            theme: {
                color: '#218D8D'
            }
        };

        const rzp = new Razorpay(options);
        rzp.on('payment.failed', function (response) {
            alert('Payment failed! Please try again.');
        });
        rzp.open();
    } else {
        placeOrder(orderData);
    }
}

// Place order in Firebase Realtime Database
function placeOrder(orderData) {
    const updates = {};
    
    // Update stock for each product
    cart.forEach(item => {
        updates[`products/${item.id}/stock`] = item.stock - item.quantity;
    });

    // Add order
    const newOrderKey = db.ref('orders').push().key;
    updates[`orders/${newOrderKey}`] = orderData;

    db.ref().update(updates)
        .then(() => {
            alert(`Order placed successfully!\n\nOrder ID: ${orderData.orderId}\nTotal: ₹${orderData.total}\n\nThank you for your purchase!`);
            cart = [];
            saveCart();
            updateCartCount();
            renderCart();
            
            document.getElementById('customerName').value = '';
            document.getElementById('customerPhone').value = '';
            document.getElementById('customerAddress').value = '';
        })
        .catch((error) => {
            console.error('Error placing order:', error);
            alert('Error placing order. Please try again.');
        });
}

// Load admin products
function loadAdminProducts() {
    const adminProductList = document.getElementById('adminProductList');
    if (!adminProductList) return;
    
    adminProductList.innerHTML = '<p>Loading products...</p>';

    db.ref('products').once('value')
        .then((snapshot) => {
            adminProductList.innerHTML = '';
            const products = snapshot.val();
            
            if (!products) {
                adminProductList.innerHTML = '<p style="color: var(--color-text-secondary);">No products yet</p>';
                return;
            }

            Object.keys(products).forEach((key) => {
                const product = products[key];
                product.id = key;
                
                const productItem = document.createElement('div');
                productItem.style.cssText = `
                    background: var(--color-surface);
                    border: 1px solid var(--color-card-border);
                    border-radius: var(--radius-lg);
                    padding: 16px;
                    display: flex;
                    gap: 16px;
                    align-items: center;
                `;
                
                productItem.innerHTML = `
                    <img src="${product.image}" alt="${product.name}" 
                         style="width: 80px; height: 80px; object-fit: cover; border-radius: var(--radius-base);"
                         onerror="this.src='https://via.placeholder.com/80'">
                    <div style="flex: 1;">
                        <h4 style="margin-bottom: 4px;">${product.name}</h4>
                        <p style="font-size: 12px; color: var(--color-text-secondary); margin-bottom: 4px;">
                            Price: ₹${product.price} | Offer: ₹${product.offer} | Stock: ${product.stock}
                        </p>
                        <p style="font-size: 12px; color: var(--color-text-secondary);">
                            Category: ${product.category || 'N/A'}
                        </p>
                    </div>
                    <div style="display: flex; gap: 8px;">
                        <button class="btn btn-secondary" onclick='editProduct(${JSON.stringify(product).replace(/'/g, "&apos;")})'>
                            Edit
                        </button>
                        <button class="btn btn-secondary" onclick="deleteProduct('${product.id}')" 
                                style="background: var(--color-error); color: white;">
                            Delete
                        </button>
                    </div>
                `;
                
                adminProductList.appendChild(productItem);
            });
        })
        .catch((error) => {
            console.error('Error loading admin products:', error);
            adminProductList.innerHTML = '<p style="color: var(--color-error);">Error loading products</p>';
        });
}

// Edit product
function editProduct(product) {
    currentEditingProduct = product;
    
    document.getElementById('formTitle').textContent = 'Edit Product';
    document.getElementById('productName').value = product.name;
    document.getElementById('productDescription').value = product.description;
    document.getElementById('productPrice').value = product.price;
    document.getElementById('productOffer').value = product.offer;
    document.getElementById('productStock').value = product.stock;
    document.getElementById('productImage').value = product.image;
    document.getElementById('productCategory').value = product.category || '';
    
    document.getElementById('submitBtn').textContent = 'Update Product';
    document.getElementById('cancelBtn').style.display = 'inline-flex';
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Cancel edit
function cancelEdit() {
    currentEditingProduct = null;
    document.getElementById('formTitle').textContent = 'Add New Product';
    document.getElementById('adminForm').reset();
    document.getElementById('submitBtn').textContent = 'Add Product';
    document.getElementById('cancelBtn').style.display = 'none';
}

// Delete product
function deleteProduct(productId) {
    if (!confirm('Are you sure you want to delete this product?')) return;

    db.ref('products/' + productId).remove()
        .then(() => {
            showNotification('Product deleted successfully!');
            loadAdminProducts();
        })
        .catch((error) => {
            console.error('Error deleting product:', error);
            alert('Error deleting product');
        });
}

// Submit admin form
function submitAdminForm() {
    const product = {
        name: document.getElementById('productName').value,
        description: document.getElementById('productDescription').value,
        price: parseInt(document.getElementById('productPrice').value),
        offer: parseInt(document.getElementById('productOffer').value),
        stock: parseInt(document.getElementById('productStock').value),
        image: document.getElementById('productImage').value,
        category: document.getElementById('productCategory').value
    };

    if (currentEditingProduct) {
        db.ref('products/' + currentEditingProduct.id).update(product)
            .then(() => {
                showAdminSuccess('Product updated successfully!');
                cancelEdit();
                loadAdminProducts();
            })
            .catch((error) => {
                console.error('Error updating product:', error);
                alert('Error updating product.');
            });
    } else {
        db.ref('products').push(product)
            .then(() => {
                showAdminSuccess('Product added successfully!');
                document.getElementById('adminForm').reset();
                loadAdminProducts();
            })
            .catch((error) => {
                console.error('Error adding product:', error);
                alert('Error adding product.');
            });
    }
}

// Show admin success message
function showAdminSuccess(message) {
    const successMsg = document.getElementById('adminSuccess');
    if (!successMsg) return;
    
    successMsg.textContent = message;
    successMsg.style.display = 'block';
    
    setTimeout(() => {
        successMsg.style.display = 'none';
    }, 3000);
}

// Load orders
function loadOrders() {
    const ordersList = document.getElementById('ordersList');
    if (!ordersList) return;
    
    ordersList.innerHTML = '<p>Loading orders...</p>';

    db.ref('orders').once('value')
        .then((snapshot) => {
            ordersList.innerHTML = '';
            const orders = snapshot.val();
            
            if (!orders) {
                ordersList.innerHTML = '<div class="empty-state"><h3>No orders yet</h3></div>';
                return;
            }

            // Convert to array and sort by timestamp
            const ordersArray = Object.keys(orders).map(key => ({
                id: key,
                ...orders[key]
            })).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

            ordersArray.forEach((order) => {
                const orderCard = document.createElement('div');
                orderCard.style.cssText = `
                    background: var(--color-surface);
                    border: 1px solid var(--color-card-border);
                    border-radius: var(--radius-lg);
                    padding: 24px;
                    margin-bottom: 16px;
                `;
                
                const itemsList = order.items.map(item => `
                    <div style="display: flex; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--color-border);">
                        <img src="${item.image || 'https://via.placeholder.com/50'}" alt="${item.name}" 
                             style="width: 50px; height: 50px; object-fit: cover; border-radius: 6px;">
                        <div style="flex: 1;">
                            <p style="font-weight: 500;">${item.name}</p>
                            <p style="font-size: 12px; color: var(--color-text-secondary);">
                                ₹${item.price} × ${item.quantity} = ₹${item.price * item.quantity}
                            </p>
                        </div>
                    </div>
                `).join('');
                
                orderCard.innerHTML = `
                    <div style="display: flex; justify-content: space-between; margin-bottom: 16px;">
                        <div>
                            <h3 style="font-size: 18px; margin-bottom: 4px;">${order.orderId}</h3>
                            <p style="font-size: 12px; color: var(--color-text-secondary);">
                                ${order.timestamp ? new Date(order.timestamp).toLocaleString() : 'Just now'}
                            </p>
                        </div>
                        <div style="text-align: right;">
                            <p style="font-size: 20px; font-weight: bold;">₹${order.total}</p>
                            <select class="form-control" style="margin-top: 8px; width: auto;" 
                                    onchange="updateOrderStatus('${order.id}', this.value)">
                                <option value="Pending" ${order.orderStatus === 'Pending' ? 'selected' : ''}>Pending</option>
                                <option value="Processing" ${order.orderStatus === 'Processing' ? 'selected' : ''}>Processing</option>
                                <option value="Shipped" ${order.orderStatus === 'Shipped' ? 'selected' : ''}>Shipped</option>
                                <option value="Delivered" ${order.orderStatus === 'Delivered' ? 'selected' : ''}>Delivered</option>
                                <option value="Cancelled" ${order.orderStatus === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                            </select>
                        </div>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
                        <div>
                            <p style="font-size: 12px; color: var(--color-text-secondary);">Customer</p>
                            <p style="font-weight: 500;">${order.customerName}</p>
                            <p style="font-size: 14px;">${order.phone}</p>
                        </div>
                        <div>
                            <p style="font-size: 12px; color: var(--color-text-secondary);">Delivery Address</p>
                            <p style="font-size: 14px;">${order.address}</p>
                        </div>
                    </div>
                    
                    <div style="display: flex; gap: 16px; margin-bottom: 16px; flex-wrap: wrap;">
                        <div>
                            <p style="font-size: 12px; color: var(--color-text-secondary);">Payment Method</p>
                            <span class="status ${order.paymentMethod === 'COD' ? 'status--warning' : 'status--info'}">
                                ${order.paymentMethod}
                            </span>
                        </div>
                        <div>
                            <p style="font-size: 12px; color: var(--color-text-secondary);">Payment Status</p>
                            <span class="status ${order.paymentStatus === 'Paid' ? 'status--success' : 'status--warning'}">
                                ${order.paymentStatus}
                            </span>
                        </div>
                        <div>
                            <p style="font-size: 12px; color: var(--color-text-secondary);">Order Status</p>
                            <span class="status ${order.orderStatus === 'Delivered' ? 'status--success' : 'status--info'}">
                                ${order.orderStatus}
                            </span>
                        </div>
                    </div>
                    
                    <details style="margin-top: 16px;">
                        <summary style="cursor: pointer; font-weight: 500; margin-bottom: 12px;">
                            View Items (${order.items.length})
                        </summary>
                        <div>${itemsList}</div>
                    </details>
                `;
                
                ordersList.appendChild(orderCard);
            });
        })
        .catch((error) => {
            console.error('Error loading orders:', error);
            ordersList.innerHTML = '<p style="color: var(--color-error);">Error loading orders</p>';
        });
}

// Update order status
function updateOrderStatus(orderId, newStatus) {
    db.ref('orders/' + orderId + '/orderStatus').set(newStatus)
        .then(() => {
            showNotification('Order status updated!');
        })
        .catch((error) => {
            console.error('Error updating order:', error);
            alert('Error updating order status');
        });
}

// Show notification
function showNotification(message) {
    const notification = document.createElement('div');
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 80px;
        right: 24px;
        background: var(--color-success);
        color: white;
        padding: 12px 20px;
        border-radius: var(--radius-base);
        box-shadow: var(--shadow-md);
        z-index: 1000;
        animation: slideIn 0.3s ease-out;
    `;
    document.body.appendChild(notification);

    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease-out';
        setTimeout(() => notification.remove(), 300);
    }, 2000);
}
