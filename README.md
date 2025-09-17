# Frontend Developer Interview Questions & Comprehensive Answers

## Core Features & Implementation

### State Management & Data Flow

**Q: How would you implement a real-time notification system that updates across multiple browser tabs?**

**Answer:** Use a combination of WebSockets/Server-Sent Events for real-time updates and BroadcastChannel API for cross-tab communication.

```javascript
// Notification service
class NotificationService {
  constructor() {
    this.channel = new BroadcastChannel('notifications');
    this.socket = new WebSocket('wss://api.example.com/notifications');
    this.subscribers = new Set();
    
    this.setupSocketHandlers();
    this.setupChannelHandlers();
  }
  
  setupSocketHandlers() {
    this.socket.onmessage = (event) => {
      const notification = JSON.parse(event.data);
      this.broadcastToTabs(notification);
      this.notifySubscribers(notification);
    };
  }
  
  setupChannelHandlers() {
    this.channel.onmessage = (event) => {
      this.notifySubscribers(event.data);
    };
  }
  
  broadcastToTabs(notification) {
    this.channel.postMessage(notification);
  }
  
  subscribe(callback) {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }
  
  notifySubscribers(notification) {
    this.subscribers.forEach(callback => callback(notification));
  }
}

// React hook usage
function useNotifications() {
  const [notifications, setNotifications] = useState([]);
  
  useEffect(() => {
    const service = new NotificationService();
    
    const unsubscribe = service.subscribe((notification) => {
      setNotifications(prev => [notification, ...prev.slice(0, 49)]); // Keep latest 50
    });
    
    return unsubscribe;
  }, []);
  
  return notifications;
}
```

**Q: Walk me through building a complex form with conditional fields, validation, and auto-save functionality**

**Answer:** Use a form state manager with schema validation and debounced auto-save.

```javascript
// Form schema and validation
const formSchema = {
  userType: { required: true, type: 'string' },
  email: { required: true, type: 'email' },
  companyName: { 
    required: (data) => data.userType === 'business',
    type: 'string' 
  },
  preferences: {
    notifications: { type: 'boolean', default: true }
  }
};

class FormManager {
  constructor(schema, initialData = {}) {
    this.schema = schema;
    this.data = { ...initialData };
    this.errors = {};
    this.touched = {};
    this.subscribers = new Set();
    this.autoSaveTimeout = null;
  }
  
  setValue(path, value) {
    this.setNestedValue(this.data, path, value);
    this.touched[path] = true;
    this.validate(path);
    this.scheduleAutoSave();
    this.notifySubscribers();
  }
  
  setNestedValue(obj, path, value) {
    const keys = path.split('.');
    const lastKey = keys.pop();
    const target = keys.reduce((o, key) => o[key] = o[key] || {}, obj);
    target[lastKey] = value;
  }
  
  validate(path) {
    const schema = this.getSchemaForPath(path);
    const value = this.getNestedValue(this.data, path);
    
    if (schema.required) {
      const isRequired = typeof schema.required === 'function' 
        ? schema.required(this.data)
        : schema.required;
        
      if (isRequired && !value) {
        this.errors[path] = 'This field is required';
        return false;
      }
    }
    
    if (schema.type === 'email' && value && !this.isValidEmail(value)) {
      this.errors[path] = 'Invalid email format';
      return false;
    }
    
    delete this.errors[path];
    return true;
  }
  
  scheduleAutoSave() {
    clearTimeout(this.autoSaveTimeout);
    this.autoSaveTimeout = setTimeout(() => {
      this.autoSave();
    }, 1000); // 1 second debounce
  }
  
  async autoSave() {
    try {
      await fetch('/api/forms/auto-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.data)
      });
    } catch (error) {
      console.error('Auto-save failed:', error);
    }
  }
  
  subscribe(callback) {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }
  
  notifySubscribers() {
    this.subscribers.forEach(callback => callback({
      data: this.data,
      errors: this.errors,
      touched: this.touched
    }));
  }
}

// React implementation
function useForm(schema, initialData) {
  const [formState, setFormState] = useState(() => ({
    data: initialData,
    errors: {},
    touched: {}
  }));
  
  const formManager = useMemo(() => 
    new FormManager(schema, initialData), [schema]
  );
  
  useEffect(() => {
    const unsubscribe = formManager.subscribe(setFormState);
    return unsubscribe;
  }, [formManager]);
  
  const setValue = useCallback((path, value) => {
    formManager.setValue(path, value);
  }, [formManager]);
  
  return { ...formState, setValue };
}

// Component usage
function ComplexForm() {
  const { data, errors, touched, setValue } = useForm(formSchema, {});
  
  return (
    <form>
      <select 
        value={data.userType || ''} 
        onChange={e => setValue('userType', e.target.value)}
      >
        <option value="">Select Type</option>
        <option value="individual">Individual</option>
        <option value="business">Business</option>
      </select>
      {errors.userType && touched.userType && <span>{errors.userType}</span>}
      
      {data.userType === 'business' && (
        <>
          <input
            placeholder="Company Name"
            value={data.companyName || ''}
            onChange={e => setValue('companyName', e.target.value)}
          />
          {errors.companyName && touched.companyName && <span>{errors.companyName}</span>}
        </>
      )}
    </form>
  );
}
```

**Q: Design a shopping cart that persists across sessions and handles concurrent updates from multiple devices**

**Answer:** Implement a hybrid approach with local storage, server sync, and conflict resolution.

```javascript
class ShoppingCart {
  constructor(userId) {
    this.userId = userId;
    this.items = new Map();
    this.version = 0;
    this.syncInProgress = false;
    
    this.loadFromStorage();
    this.startPeriodicSync();
    this.setupVisibilityHandler();
  }
  
  loadFromStorage() {
    const stored = localStorage.getItem(`cart_${this.userId}`);
    if (stored) {
      const { items, version } = JSON.parse(stored);
      this.items = new Map(items);
      this.version = version;
    }
  }
  
  saveToStorage() {
    localStorage.setItem(`cart_${this.userId}`, JSON.stringify({
      items: Array.from(this.items.entries()),
      version: this.version,
      timestamp: Date.now()
    }));
  }
  
  async addItem(productId, quantity = 1) {
    const current = this.items.get(productId) || { quantity: 0, addedAt: Date.now() };
    this.items.set(productId, {
      ...current,
      quantity: current.quantity + quantity,
      updatedAt: Date.now()
    });
    
    this.version++;
    this.saveToStorage();
    await this.syncWithServer();
    this.notifySubscribers();
  }
  
  async syncWithServer() {
    if (this.syncInProgress) return;
    this.syncInProgress = true;
    
    try {
      const response = await fetch(`/api/cart/${this.userId}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: Array.from(this.items.entries()),
          version: this.version
        })
      });
      
      const serverData = await response.json();
      
      if (serverData.version > this.version) {
        // Server has newer data, merge conflicts
        await this.resolveConflicts(serverData);
      }
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      this.syncInProgress = false;
    }
  }
  
  async resolveConflicts(serverData) {
    const mergedItems = new Map();
    
    // Merge strategy: take the higher quantity for each item
    for (const [productId, serverItem] of serverData.items) {
      const localItem = this.items.get(productId);
      
      if (!localItem) {
        mergedItems.set(productId, serverItem);
      } else if (serverItem.updatedAt > localItem.updatedAt) {
        mergedItems.set(productId, {
          ...serverItem,
          quantity: Math.max(localItem.quantity, serverItem.quantity)
        });
      } else {
        mergedItems.set(productId, localItem);
      }
    }
    
    // Add any local items not on server
    for (const [productId, localItem] of this.items) {
      if (!mergedItems.has(productId)) {
        mergedItems.set(productId, localItem);
      }
    }
    
    this.items = mergedItems;
    this.version = serverData.version + 1;
    this.saveToStorage();
    this.notifySubscribers();
  }
  
  startPeriodicSync() {
    setInterval(() => this.syncWithServer(), 30000); // Sync every 30s
  }
  
  setupVisibilityHandler() {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.syncWithServer(); // Sync when tab becomes visible
      }
    });
  }
}
```

### Performance & UX Patterns

**Q: Implement infinite scrolling with virtualization for a list of 100,000+ items**

**Answer:** Use virtual scrolling to render only visible items plus a buffer.

```javascript
function VirtualizedList({ items, itemHeight = 50, containerHeight = 400 }) {
  const [scrollTop, setScrollTop] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  
  const containerRef = useRef();
  const isScrolling = useRef(false);
  const scrollTimeout = useRef();
  
  // Calculate visible range
  const startIndex = Math.floor(scrollTop / itemHeight);
  const endIndex = Math.min(
    startIndex + Math.ceil(containerHeight / itemHeight) + 1,
    items.length - 1
  );
  
  const visibleItems = items.slice(startIndex, endIndex + 1);
  
  const totalHeight = items.length * itemHeight;
  const offsetY = startIndex * itemHeight;
  
  const handleScroll = useCallback((e) => {
    const scrollTop = e.currentTarget.scrollTop;
    setScrollTop(scrollTop);
    
    // Loading more items when near bottom
    if (scrollTop + containerHeight >= totalHeight - (itemHeight * 5)) {
      // Load more items
      console.log('Load more items');
    }
    
    // Smooth scrolling detection
    isScrolling.current = true;
    clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(() => {
      isScrolling.current = false;
    }, 150);
  }, [containerHeight, totalHeight, itemHeight]);
  
  useEffect(() => {
    const observer = new ResizeObserver(entries => {
      setContainerWidth(entries[0].contentRect.width);
    });
    
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    
    return () => observer.disconnect();
  }, []);
  
  return (
    <div
      ref={containerRef}
      style={{ height: containerHeight, overflow: 'auto' }}
      onScroll={handleScroll}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        <div style={{ transform: `translateY(${offsetY}px)` }}>
          {visibleItems.map((item, index) => (
            <div
              key={startIndex + index}
              style={{ 
                height: itemHeight,
                display: 'flex',
                alignItems: 'center',
                padding: '0 16px',
                borderBottom: '1px solid #eee'
              }}
            >
              {item.name} - {item.description}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Enhanced version with dynamic item heights
function DynamicVirtualList({ items, estimatedItemHeight = 50 }) {
  const [itemHeights, setItemHeights] = useState(new Map());
  const [scrollTop, setScrollTop] = useState(0);
  const measurerRef = useRef(new Map());
  
  const getItemHeight = (index) => {
    return itemHeights.get(index) || estimatedItemHeight;
  };
  
  const getTotalHeight = () => {
    return items.reduce((total, _, index) => total + getItemHeight(index), 0);
  };
  
  const getVisibleRange = () => {
    let startIndex = 0;
    let currentOffset = 0;
    
    // Find start index
    for (let i = 0; i < items.length; i++) {
      const itemHeight = getItemHeight(i);
      if (currentOffset + itemHeight > scrollTop) {
        startIndex = i;
        break;
      }
      currentOffset += itemHeight;
    }
    
    // Find end index
    let endIndex = startIndex;
    let visibleHeight = 0;
    for (let i = startIndex; i < items.length && visibleHeight < containerHeight + 200; i++) {
      visibleHeight += getItemHeight(i);
      endIndex = i;
    }
    
    return { startIndex, endIndex, offsetY: currentOffset };
  };
  
  const measureItem = useCallback((index, element) => {
    if (element) {
      const height = element.getBoundingClientRect().height;
      setItemHeights(prev => new Map(prev).set(index, height));
    }
  }, []);
  
  return (
    // Implementation with dynamic measurements...
    <div>Virtual list with dynamic heights</div>
  );
}
```

**Q: Design a search-as-you-type feature with debouncing, caching, and result highlighting**

**Answer:** Implement with debounced API calls, LRU cache, and text highlighting.

```javascript
class SearchCache {
  constructor(maxSize = 100) {
    this.cache = new Map();
    this.maxSize = maxSize;
  }
  
  get(query) {
    if (this.cache.has(query)) {
      // Move to end (most recently used)
      const value = this.cache.get(query);
      this.cache.delete(query);
      this.cache.set(query, value);
      return value;
    }
    return null;
  }
  
  set(query, results) {
    if (this.cache.size >= this.maxSize) {
      // Remove least recently used (first item)
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    this.cache.set(query, results);
  }
}

function useSearch(searchFn, options = {}) {
  const {
    debounceMs = 300,
    minQueryLength = 2,
    cacheSize = 100
  } = options;
  
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const cache = useRef(new SearchCache(cacheSize));
  const abortController = useRef();
  const debounceTimeout = useRef();
  
  const performSearch = useCallback(async (searchQuery) => {
    if (searchQuery.length < minQueryLength) {
      setResults([]);
      setLoading(false);
      return;
    }
    
    // Check cache first
    const cachedResults = cache.current.get(searchQuery);
    if (cachedResults) {
      setResults(cachedResults);
      setLoading(false);
      return;
    }
    
    // Cancel previous request
    if (abortController.current) {
      abortController.current.abort();
    }
    abortController.current = new AbortController();
    
    setLoading(true);
    setError(null);
    
    try {
      const results = await searchFn(searchQuery, {
        signal: abortController.current.signal
      });
      
      cache.current.set(searchQuery, results);
      setResults(results);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message);
        setResults([]);
      }
    } finally {
      setLoading(false);
    }
  }, [searchFn, minQueryLength]);
  
  useEffect(() => {
    clearTimeout(debounceTimeout.current);
    
    debounceTimeout.current = setTimeout(() => {
      performSearch(query);
    }, debounceMs);
    
    return () => clearTimeout(debounceTimeout.current);
  }, [query, performSearch, debounceMs]);
  
  return {
    query,
    setQuery,
    results,
    loading,
    error,
    clearResults: () => setResults([])
  };
}

// Text highlighting utility
function highlightText(text, query) {
  if (!query) return text;
  
  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  const parts = text.split(regex);
  
  return parts.map((part, index) => 
    regex.test(part) ? (
      <mark key={index} className="highlight">{part}</mark>
    ) : part
  );
}

// Search component
function SearchBox() {
  const searchApi = useCallback(async (query, { signal }) => {
    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      signal
    });
    
    if (!response.ok) throw new Error('Search failed');
    return response.json();
  }, []);
  
  const { query, setQuery, results, loading, error } = useSearch(searchApi);
  const [showResults, setShowResults] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  
  const handleKeyDown = (e) => {
    if (!showResults) return;
    
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < results.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => prev > 0 ? prev - 1 : -1);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0) {
          // Handle selection
          console.log('Selected:', results[selectedIndex]);
          setShowResults(false);
        }
        break;
      case 'Escape':
        setShowResults(false);
        setSelectedIndex(-1);
        break;
    }
  };
  
  return (
    <div className="search-container">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setShowResults(true)}
        onBlur={() => setTimeout(() => setShowResults(false), 200)}
        onKeyDown={handleKeyDown}
        placeholder="Search..."
        className="search-input"
      />
      
      {showResults && (query.length >= 2 || loading) && (
        <div className="search-results">
          {loading && <div className="search-loading">Searching...</div>}
          {error && <div className="search-error">{error}</div>}
          
          {results.map((result, index) => (
            <div
              key={result.id}
              className={`search-result ${index === selectedIndex ? 'selected' : ''}`}
              onClick={() => {
                console.log('Selected:', result);
                setShowResults(false);
              }}
            >
              <div className="result-title">
                {highlightText(result.title, query)}
              </div>
              <div className="result-description">
                {highlightText(result.description, query)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

## Architecture & Design Patterns

**Q: How would you structure a micro-frontend architecture? What are the trade-offs?**

**Answer:** Implement using Module Federation or single-spa with clear boundaries and shared dependencies.

```javascript
// Shell application (webpack.config.js)
const ModuleFederationPlugin = require('@module-federation/webpack');

module.exports = {
  plugins: [
    new ModuleFederationPlugin({
      name: 'shell',
      remotes: {
        dashboard: 'dashboard@http://localhost:3001/remoteEntry.js',
        profile: 'profile@http://localhost:3002/remoteEntry.js',
        analytics: 'analytics@http://localhost:3003/remoteEntry.js'
      },
      shared: {
        react: { singleton: true },
        'react-dom': { singleton: true },
        '@shared/design-system': { singleton: true }
      }
    })
  ]
};

// Micro-frontend container
class MicrofrontendContainer {
  constructor() {
    this.apps = new Map();
    this.eventBus = new EventTarget();
    this.sharedState = new Proxy({}, {
      set: (target, property, value) => {
        target[property] = value;
        this.eventBus.dispatchEvent(new CustomEvent('stateChange', {
          detail: { property, value }
        }));
        return true;
      }
    });
  }
  
  async loadMicrofrontend(name, config) {
    try {
      const module = await import(config.remoteEntry);
      const component = await module.get(config.exposedModule);
      
      this.apps.set(name, {
        component: component(),
        config,
        mounted: false
      });
      
      return this.apps.get(name);
    } catch (error) {
      console.error(`Failed to load microfrontend ${name}:`, error);
      return null;
    }
  }
  
  mountApp(name, container) {
    const app = this.apps.get(name);
    if (!app || app.mounted) return;
    
    // Pass shared context to microfrontend
    const appInstance = new app.component({
      container,
      eventBus: this.eventBus,
      sharedState: this.sharedState,
      router: this.router
    });
    
    app.instance = appInstance;
    app.mounted = true;
    
    return appInstance;
  }
  
  unmountApp(name) {
    const app = this.apps.get(name);
    if (!app || !app.mounted) return;
    
    if (app.instance && typeof app.instance.unmount === 'function') {
      app.instance.unmount();
    }
    
    app.mounted = false;
  }
}

// Microfrontend wrapper component
function MicrofrontendWrapper({ name, fallback, ...props }) {
  const containerRef = useRef();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  useEffect(() => {
    let mounted = true;
    
    const loadApp = async () => {
      try {
        const appConfig = getMicrofrontendConfig(name);
        const loadedApp = await window.microfrontendContainer.loadMicrofrontend(name, appConfig);
        
        if (mounted) {
          if (loadedApp) {
            setApp(loadedApp);
            setError(null);
          } else {
            setError(`Failed to load ${name}`);
          }
          setLoading(false);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message);
          setLoading(false);
        }
      }
    };
    
    loadApp();
    
    return () => {
      mounted = false;
      if (app) {
        window.microfrontendContainer.unmountApp(name);
      }
    };
  }, [name]);
  
  useEffect(() => {
    if (app && containerRef.current) {
      window.microfrontendContainer.mountApp(name, containerRef.current);
    }
  }, [app, name]);
  
  if (loading) return <div>Loading {name}...</div>;
  if (error) return fallback || <div>Error loading {name}: {error}</div>;
  
  return <div ref={containerRef} {...props} />;
}

/**
 * Trade-offs:
 * 
 * Pros:
 * - Independent deployment and development
 * - Technology diversity
 * - Team autonomy
 * - Scalable development
 * 
 * Cons:
 * - Increased complexity
 * - Network overhead
 * - Shared dependency management
 * - Cross-app communication challenges
 * - Testing complexity
 */
```

**Q: When would you choose Context API vs Redux vs Zustand vs Jotai? Provide specific scenarios**

**Answer:** Each has specific use cases based on complexity, performance, and team needs.

```javascript
// Context API - Simple, component-tree scoped state
// Use for: Theme, user auth, small app state
const ThemeContext = createContext();

function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('light');
  
  const toggleTheme = useCallback(() => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  }, []);
  
  const value = useMemo(() => ({
    theme,
    toggleTheme
  }), [theme, toggleTheme]);
  
  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

// Redux - Complex state with time-travel debugging
// Use for: Large apps, complex state logic, debugging needs
import { createSlice, configureStore } from '@reduxjs/toolkit';

const userSlice = createSlice({
  name: 'user',
  initialState: {
    profile: null,
    preferences: {},
    loading: false,
    error: null
  },
  reducers: {
    setProfile: (state, action) => {
      state.profile = action.payload;
    },
    updatePreference: (state, action) => {
      const { key, value } = action.payload;
      state.preferences[key] = value;
    },
    setLoading: (state, action) => {
      state.loading = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUser.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchUser.fulfilled, (state, action) => {
        state.loading = false;
        state.profile = action.payload;
      })
      .addCase(fetchUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      });
  }
});

// Zustand - Simple global state
// Use for: Medium apps, simple global state, no boilerplate
import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

const useStore = create(
  devtools(
    persist(
      (set, get) => ({
        // State
        todos: [],
        filter: 'all',
        
        // Actions
        addTodo: (text) => set((state) => ({
          todos: [...state.todos, {
            id: Date.now(),
            text,
            completed: false,
            createdAt: Date.now()
          }]
        })),
        
        toggleTodo: (id) => set((state) => ({
          todos: state.todos.map(todo =>
            todo.id === id ? { ...todo, completed: !todo.completed } : todo
          )
        })),
        
        setFilter: (filter) => set({ filter }),
        
        // Computed
        get filteredTodos() {
          const { todos, filter } = get();
          switch (filter) {
            case 'active':
              return todos.filter(todo => !todo.completed);
            case 'completed':
              return todos.filter(todo => todo.completed);
            default:
              return todos;
          }
        }
      }),
      { name: 'todo-store' }
    ),
    { name: 'todo-store' }
  )
);

// Jotai - Atomic state management
// Use for: Component-level state, derived state, fine-grained updates
import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';

// Atoms
const countAtom = atom(0);
const nameAtom = atom('');
const ageAtom = atom(25);

// Derived atoms
const greetingAtom = atom((get) => {
  const name = get(nameAtom);
  const age = get(ageAtom);
  return `Hello ${name}, you are ${age} years old`;
});

// Async atoms
const userAtom = atom(null);
const userPostsAtom = atom(async (get) => {
  const user = get(userAtom);
  if (!user) return [];
  
  const response = await fetch(`/api/users/${user.id}/posts`);
  return response.json();
});

// Write-only atoms for actions
const incrementAtom = atom(null, (get, set) => {
  set(countAtom, get(countAtom) + 1);
});

function JotaiExample() {
  const [count, setCount] = useAtom(countAtom);
  const greeting = useAtomValue(greetingAtom);
  const increment = useSetAtom(incrementAtom);
  
  return (
    <div>
      <p>Count: {count}</p>
      <p>{greeting}</p>
      <button onClick={increment}>Increment</button>
    </div>
  );
}

/**
 * Decision Matrix:
 * 
 * Context API:
 * - Small to medium apps
 * - Simple state (theme, auth)
 * - Component tree scoped
 * - No external dependencies
 * 
 * Redux:
 * - Large, complex applications
 * - Time-travel debugging needed
 * - Complex async logic
 * - Team needs predictable patterns
 * 
 * Zustand:
 * - Medium apps
 * - Want simplicity with global state
 * - TypeScript-friendly
 * - Minimal boilerplate
 * 
 * Jotai:
 * - Fine-grained reactivity needed
 * - Lots of derived state
 * - Component-level state management
 * - Bottom-up approach preferred
 */
```

## Performance & Optimization

**Q: How would you optimize a React app that's showing slow initial load times?**

**Answer:** Implement code splitting, lazy loading, and bundle analysis with systematic performance monitoring.

```javascript
// Code splitting and lazy loading
import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';

// Lazy load route components
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Profile = lazy(() => import('./pages/Profile'));
const Analytics = lazy(() => 
  import('./pages/Analytics').then(module => ({
    default: module.Analytics
  }))
);

// Custom loading component
function RouteLoader({ children }) {
  return (
    <Suspense fallback={
      <div className="route-loading">
        <div className="spinner" />
        <p>Loading...</p>
      </div>
    }>
      {children}
    </Suspense>
  );
}

// Progressive loading with preloading
class RoutePreloader {
  static preloadedRoutes = new Set();
  
  static preload(routeImport) {
    if (this.preloadedRoutes.has(routeImport)) return;
    
    routeImport().catch(err => {
      console.warn('Route preload failed:', err);
    });
    
    this.preloadedRoutes.add(routeImport);
  }
  
  static preloadOnHover(routeImport) {
    return {
      onMouseEnter: () => this.preload(routeImport),
      onFocus: () => this.preload(routeImport)
    };
  }
}

// Optimized App component
function App() {
  return (
    <div className="app">
      <nav>
        <Link 
          to="/dashboard" 
          {...RoutePreloader.preloadOnHover(() => import('./pages/Dashboard'))}
        >
          Dashboard
        </Link>
        <Link 
          to="/profile"
          {...RoutePreloader.preloadOnHover(() => import('./pages/Profile'))}
        >
          Profile
        </Link>
      </nav>
      
      <RouteLoader>
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/analytics" element={<Analytics />} />
        </Routes>
      </RouteLoader>
    </div>
  );
}

// Bundle analysis and optimization utilities
class BundleAnalyzer {
  static measureComponentLoad(componentName) {
    return function(WrappedComponent) {
      return function MeasuredComponent(props) {
        useEffect(() => {
          performance.mark(`${componentName}-start`);
          
          return () => {
            performance.mark(`${componentName}-end`);
            performance.measure(
              `${componentName}-load`,
              `${componentName}-start`,
              `${componentName}-end`
            );
          };
        }, []);
        
        return <WrappedComponent {...props} />;
      };
    };
  }
  
  static getLargestComponents() {
    const measures = performance.getEntriesByType('measure');
    return measures
      .filter(measure => measure.name.endsWith('-load'))
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10);
  }
}

// Resource optimization
class ResourceOptimizer {
  static createImageLoader() {
    const imageCache = new Map();
    
    return {
      preloadImage: (src) => {
        if (imageCache.has(src)) return imageCache.get(src);
        
        const promise = new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });
        
        imageCache.set(src, promise);
        return promise;
      },
      
      preloadImages: (srcList) => {
        return Promise.all(srcList.map(src => this.preloadImage(src)));
      }
    };
  }
  
  static deferNonCriticalCSS() {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.href = '/styles/non-critical.css';
    link.as = 'style';
    link.onload = function() {
      this.onload = null;
      this.rel = 'stylesheet';
    };
    document.head.appendChild(link);
  }
  
  static prefetchDNS(domains) {
    domains.forEach(domain => {
      const link = document.createElement('link');
      link.rel = 'dns-prefetch';
      link.href = domain;
      document.head.appendChild(link);
    });
  }
}

// Critical path optimization
function CriticalPathOptimizer() {
  useEffect(() => {
    // Defer non-critical JavaScript
    const deferredScripts = [
      '/js/analytics.js',
      '/js/chat-widget.js',
      '/js/marketing-tools.js'
    ];
    
    const loadDeferredScripts = () => {
      deferredScripts.forEach(src => {
        const script = document.createElement('script');
        script.src = src;
        script.defer = true;
        document.head.appendChild(script);
      });
    };
    
    // Load after initial paint
    requestIdleCallback(loadDeferredScripts, { timeout: 5000 });
  }, []);
  
  return null;
}

// Performance monitoring hook
function usePerformanceMonitoring() {
  useEffect(() => {
    // Monitor Core Web Vitals
    import('web-vitals').then(({ getCLS, getFID, getFCP, getLCP, getTTFB }) => {
      getCLS(metric => console.log('CLS:', metric));
      getFID(metric => console.log('FID:', metric));
      getFCP(metric => console.log('FCP:', metric));
      getLCP(metric => console.log('LCP:', metric));
      getTTFB(metric => console.log('TTFB:', metric));
    });
    
    // Monitor long tasks
    if ('PerformanceObserver' in window) {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            console.warn('Long task detected:', entry);
          }
        }
      });
      observer.observe({ entryTypes: ['longtask'] });
      
      return () => observer.disconnect();
    }
  }, []);
}
```

**Q: Design a caching strategy for expensive computations in the frontend**

**Answer:** Implement multi-level caching with LRU eviction and dependency invalidation.

```javascript
// Multi-level cache implementation
class MultiLevelCache {
  constructor(options = {}) {
    this.memoryCache = new LRUCache(options.memorySize || 100);
    this.indexedDBCache = new IndexedDBCache('computations');
    this.ttl = options.ttl || 1000 * 60 * 60; // 1 hour default
  }
  
  async get(key, dependencies = []) {
    // Check memory cache first
    const memoryResult = this.memoryCache.get(key);
    if (memoryResult && this.isValid(memoryResult, dependencies)) {
      return memoryResult.data;
    }
    
    // Check IndexedDB cache
    const dbResult = await this.indexedDBCache.get(key);
    if (dbResult && this.isValid(dbResult, dependencies)) {
      // Promote to memory cache
      this.memoryCache.set(key, dbResult);
      return dbResult.data;
    }
    
    return null;
  }
  
  async set(key, data, dependencies = []) {
    const cacheEntry = {
      data,
      timestamp: Date.now(),
      dependencies: dependencies.map(dep => ({
        key: dep.key,
        version: dep.version || this.getVersion(dep.key)
      }))
    };
    
    // Store in both caches
    this.memoryCache.set(key, cacheEntry);
    await this.indexedDBCache.set(key, cacheEntry);
  }
  
  isValid(cacheEntry, dependencies) {
    // Check TTL
    if (Date.now() - cacheEntry.timestamp > this.ttl) {
      return false;
    }
    
    // Check dependency versions
    for (const dep of dependencies) {
      const cachedDep = cacheEntry.dependencies.find(d => d.key === dep.key);
      if (!cachedDep || cachedDep.version !== (dep.version || this.getVersion(dep.key))) {
        return false;
      }
    }
    
    return true;
  }
  
  invalidate(pattern) {
    this.memoryCache.invalidate(pattern);
    this.indexedDBCache.invalidate(pattern);
  }
}

// LRU Cache implementation
class LRUCache {
  constructor(maxSize = 100) {
    this.maxSize = maxSize;
    this.cache = new Map();
  }
  
  get(key) {
    if (this.cache.has(key)) {
      const value = this.cache.get(key);
      // Move to end (mark as recently used)
      this.cache.delete(key);
      this.cache.set(key, value);
      return value;
    }
    return null;
  }
  
  set(key, value) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxSize) {
      // Remove least recently used (first item)
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    
    this.cache.set(key, value);
  }
  
  invalidate(pattern) {
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
      }
    }
  }
}

// IndexedDB cache wrapper
class IndexedDBCache {
  constructor(storeName) {
    this.storeName = storeName;
    this.dbPromise = this.initDB();
  }
  
  async initDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('AppCache', 1);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'key' });
        }
      };
    });
  }
  
  async get(key) {
    const db = await this.dbPromise;
    const transaction = db.transaction([this.storeName], 'readonly');
    const store = transaction.objectStore(this.storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  
  async set(key, data) {
    const db = await this.dbPromise;
    const transaction = db.transaction([this.storeName], 'readwrite');
    const store = transaction.objectStore(this.storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.put({ key, ...data });
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}

// Computation cache hook
function useComputationCache(computeFn, dependencies, options = {}) {
  const cache = useRef(new MultiLevelCache(options));
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const computeKey = useMemo(() => {
    return `${computeFn.name || 'computation'}_${JSON.stringify(dependencies)}`;
  }, [computeFn, dependencies]);
  
  const compute = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Check cache first
      const cached = await cache.current.get(computeKey, dependencies);
      if (cached !== null) {
        setResult(cached);
        setLoading(false);
        return cached;
      }
      
      // Perform computation
      const computed = await computeFn(...dependencies.map(d => d.value || d));
      
      // Cache result
      await cache.current.set(computeKey, computed, dependencies);
      
      setResult(computed);
      return computed;
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [computeFn, computeKey, dependencies]);
  
  useEffect(() => {
    compute();
  }, [compute]);
  
  const invalidate = useCallback((pattern) => {
    cache.current.invalidate(pattern || computeKey);
    compute(); // Recompute
  }, [computeKey, compute]);
  
  return { result, loading, error, invalidate, recompute: compute };
}

// Example usage
function ExpensiveComponent({ data, filters }) {
  // Expensive data transformation
  const processData = useCallback(async (rawData, filterConfig) => {
    // Simulate expensive computation
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    return rawData
      .filter(item => filterConfig.categories.includes(item.category))
      .map(item => ({
        ...item,
        computed: item.value * filterConfig.multiplier,
        aggregated: item.subItems.reduce((sum, sub) => sum + sub.value, 0)
      }))
      .sort((a, b) => b.computed - a.computed);
  }, []);
  
  const { result: processedData, loading, error, invalidate } = useComputationCache(
    processData,
    [
      { key: 'data', value: data, version: data.version },
      { key: 'filters', value: filters, version: filters.lastModified }
    ],
    { ttl: 1000 * 60 * 5 } // 5 minutes
  );
  
  if (loading) return <div>Processing data...</div>;
  if (error) return <div>Error: {error.message}</div>;
  
  return (
    <div>
      <button onClick={() => invalidate()}>Refresh</button>
      {processedData?.map(item => (
        <div key={item.id}>{item.name}: {item.computed}</div>
      ))}
    </div>
  );
}
```

## Error Handling & Resilience

**Q: Implement a robust error boundary system with different fallback strategies**

**Answer:** Create a hierarchical error boundary system with contextual fallbacks and recovery mechanisms.

```javascript
// Base Error Boundary with different strategies
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: 0
    };
  }
  
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  
  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    
    // Log error to monitoring service
    this.logErrorToService(error, errorInfo);
    
    // Report to analytics
    if (window.gtag) {
      window.gtag('event', 'exception', {
        description: error.message,
        fatal: this.props.level === 'app'
      });
    }
  }
  
  logErrorToService(error, errorInfo) {
    const errorData = {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      props: this.props.errorMetadata || {},
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      level: this.props.level || 'component',
      retryCount: this.state.retryCount
    };
    
    // Send to error tracking service
    fetch('/api/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(errorData)
    }).catch(console.error);
  }
  
  handleRetry = () => {
    this.setState(prevState => ({
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: prevState.retryCount + 1
    }));
  };
  
  render() {
    if (this.state.hasError) {
      const { fallback, level = 'component', maxRetries = 3 } = this.props;
      
      // Custom fallback component
      if (fallback) {
        return fallback(this.state.error, {
          retry: this.handleRetry,
          canRetry: this.state.retryCount < maxRetries
        });
      }
      
      // Different fallbacks based on error level
      switch (level) {
        case 'app':
          return <AppLevelError error={this.state.error} onRetry={this.handleRetry} />;
        case 'page':
          return <PageLevelError error={this.state.error} onRetry={this.handleRetry} />;
        case 'section':
          return <SectionLevelError error={this.state.error} onRetry={this.handleRetry} />;
        default:
          return <ComponentLevelError error={this.state.error} onRetry={this.handleRetry} />;
      }
    }
    
    return this.props.children;
  }
}

// Specialized Error Boundary Components
function AppLevelError({ error, onRetry }) {
  return (
    <div className="error-page">
      <div className="error-container">
        <h1>🚨 Something went wrong</h1>
        <p>We're sorry, but something unexpected happened. Please try refreshing the page.</p>
        
        <div className="error-actions">
          <button onClick={onRetry} className="btn-primary">
            Try Again
          </button>
          <button onClick={() => window.location.reload()} className="btn-secondary">
            Refresh Page
          </button>
          <a href="/support" className="btn-link">
            Contact Support
          </a>
        </div>
        
        {process.env.NODE_ENV === 'development' && (
          <details className="error-details">
            <summary>Error Details (Development)</summary>
            <pre>{error.stack}</pre>
          </details>
        )}
      </div>
    </div>
  );
}

function PageLevelError({ error, onRetry }) {
  const navigate = useNavigate();
  
  return (
    <div className="page-error">
      <div className="error-content">
        <h2>Page Unavailable</h2>
        <p>This page encountered an error and couldn't load properly.</p>
        
        <div className="error-actions">
          <button onClick={onRetry}>Retry</button>
          <button onClick={() => navigate(-1)}>Go Back</button>
          <button onClick={() => navigate('/')}>Home</button>
        </div>
      </div>
    </div>
  );
}

function SectionLevelError({ error, onRetry }) {
  return (
    <div className="section-error">
      <div className="error-message">
        <span className="error-icon">⚠️</span>
        <span>This section couldn't load</span>
        <button onClick={onRetry} className="retry-btn">↻</button>
      </div>
    </div>
  );
}

// Error Boundary Hook for functional components
function useErrorBoundary() {
  const [error, setError] = useState(null);
  
  useEffect(() => {
    if (error) {
      throw error;
    }
  }, [error]);
  
  const captureError = useCallback((error) => {
    setError(error);
  }, []);
  
  return captureError;
}

// Async Error Boundary for handling promise rejections
class AsyncErrorBoundary extends ErrorBoundary {
  componentDidMount() {
    window.addEventListener('unhandledrejection', this.handlePromiseRejection);
  }
  
  componentWillUnmount() {
    window.removeEventListener('unhandledrejection', this.handlePromiseRejection);
  }
  
  handlePromiseRejection = (event) => {
    // Only handle promise rejections from this component tree
    if (this.props.catchAsync) {
      this.componentDidCatch(event.reason, { componentStack: 'Promise rejection' });
      event.preventDefault();
    }
  };
}

// Network Error Boundary
function NetworkErrorBoundary({ children }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [networkError, setNetworkError] = useState(null);
  
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setNetworkError(null);
    };
    
    const handleOffline = () => {
      setIsOnline(false);
      setNetworkError(new Error('No internet connection'));
    };
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  
  if (!isOnline || networkError) {
    return (
      <div className="network-error">
        <div className="offline-indicator">
          <span>📶</span>
          <p>You're offline. Some features may not be available.</p>
          <button onClick={() => window.location.reload()}>
            Retry when back online
          </button>
        </div>
      </div>
    );
  }
  
  return children;
}

// Complete Error Boundary Setup
function AppWithErrorBoundaries() {
  return (
    <ErrorBoundary level="app" maxRetries={1}>
      <NetworkErrorBoundary>
        <AsyncErrorBoundary catchAsync>
          <Router>
            <Routes>
              <Route path="/" element={
                <ErrorBoundary level="page">
                  <HomePage />
                </ErrorBoundary>
              } />
              <Route path="/dashboard" element={
                <ErrorBoundary level="page">
                  <DashboardPage />
                </ErrorBoundary>
              } />
            </Routes>
          </Router>
        </AsyncErrorBoundary>
      </NetworkErrorBoundary>
    </ErrorBoundary>
  );
}

// Usage with specific fallbacks
function DashboardPage() {
  return (
    <div className="dashboard">
      <ErrorBoundary 
        level="section"
        fallback={(error, { retry, canRetry }) => (
          <div className="widget-error">
            <p>Chart widget failed to load</p>
            {canRetry && <button onClick={retry}>Retry</button>}
          </div>
        )}
      >
        <ChartWidget />
      </ErrorBoundary>
      
      <ErrorBoundary level="section">
        <StatsWidget />
      </ErrorBoundary>
    </div>
  );
}
```

## Testing & Quality

**Q: Write comprehensive tests for a complex form with async validation**

**Answer:** Use React Testing Library with mock API calls and user event simulation.

```javascript
// Form component to test
function AsyncValidationForm({ onSubmit }) {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  
  const [errors, setErrors] = useState({});
  const [validating, setValidating] = useState({});
  const [submitting, setSubmitting] = useState(false);
  
  const validateUsername = useCallback(async (username) => {
    if (!username) return 'Username is required';
    if (username.length < 3) return 'Username must be at least 3 characters';
    
    // Async validation - check if username is available
    try {
      setValidating(prev => ({ ...prev, username: true }));
      const response = await fetch(`/api/validate-username?username=${username}`);
      const result = await response.json();
      
      if (!result.available) {
        return 'Username is already taken';
      }
      return null;
    } catch (error) {
      return 'Could not validate username';
    } finally {
      setValidating(prev => ({ ...prev, username: false }));
    }
  }, []);
  
  const validateEmail = useCallback(async (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email) return 'Email is required';
    if (!emailRegex.test(email)) return 'Invalid email format';
    
    try {
      setValidating(prev => ({ ...prev, email: true }));
      const response = await fetch(`/api/validate-email?email=${email}`);
      const result = await response.json();
      
      if (!result.available) {
        return 'Email is already registered';
      }
      return null;
    } catch (error) {
      return 'Could not validate email';
    } finally {
      setValidating(prev => ({ ...prev, email: false }));
    }
  }, []);
  
  const handleFieldChange = async (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    
    // Debounced validation
    clearTimeout(window[`${field}ValidationTimeout`]);
    window[`${field}ValidationTimeout`] = setTimeout(async () => {
      let error = null;
      
      switch (field) {
        case 'username':
          error = await validateUsername(value);
          break;
        case 'email':
          error = await validateEmail(value);
          break;
        case 'password':
          if (!value) error = 'Password is required';
          else if (value.length < 8) error = 'Password must be at least 8 characters';
          break;
        case 'confirmPassword':
          if (value !== formData.password) error = 'Passwords do not match';
          break;
      }
      
      setErrors(prev => ({ ...prev, [field]: error }));
    }, 500);
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    
    try {
      // Validate all fields
      const usernameError = await validateUsername(formData.username);
      const emailError = await validateEmail(formData.email);
      
      const allErrors = {
        username: usernameError,
        email: emailError,
        password: !formData.password ? 'Password is required' : null,
        confirmPassword: formData.password !== formData.confirmPassword ? 'Passwords do not match' : null
      };
      
      setErrors(allErrors);
      
      const hasErrors = Object.values(allErrors).some(Boolean);
      if (!hasErrors) {
        await onSubmit(formData);
      }
    } catch (error) {
      setErrors({ submit: 'Submission failed. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };
  
  return (
    <form onSubmit={handleSubmit} data-testid="async-form">
      <div>
        <label htmlFor="username">Username</label>
        <input
          id="username"
          type="text"
          value={formData.username}
          onChange={(e) => handleFieldChange('username', e.target.value)}
          aria-describedby="username-error"
          aria-invalid={!!errors.username}
        />
        {validating.username && <span data-testid="username-validating">Validating...</span>}
        {errors.username && (
          <span id="username-error" role="alert" data-testid="username-error">
            {errors.username}
          </span>
        )}
      </div>
      
      <div>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          value={formData.email}
          onChange={(e) => handleFieldChange('email', e.target.value)}
          aria-describedby="email-error"
          aria-invalid={!!errors.email}
        />
        {validating.email && <span data-testid="email-validating">Validating...</span>}
        {errors.email && (
          <span id="email-error" role="alert" data-testid="email-error">
            {errors.email}
          </span>
        )}
      </div>
      
      <div>
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={formData.password}
          onChange={(e) => handleFieldChange('password', e.target.value)}
          aria-describedby="password-error"
          aria-invalid={!!errors.password}
        />
        {errors.password && (
          <span id="password-error" role="alert" data-testid="password-error">
            {errors.password}
          </span>
        )}
      </div>
      
      <div>
        <label htmlFor="confirm-password">Confirm Password</label>
        <input
          id="confirm-password"
          type="password"
          value={formData.confirmPassword}
          onChange={(e) => handleFieldChange('confirmPassword', e.target.value)}
          aria-describedby="confirm-password-error"
          aria-invalid={!!errors.confirmPassword}
        />
        {errors.confirmPassword && (
          <span id="confirm-password-error" role="alert" data-testid="confirm-password-error">
            {errors.confirmPassword}
          </span>
        )}
      </div>
      
      <button 
        type="submit"
        disabled={submitting || Object.values(validating).some(Boolean)}
        data-testid="submit-button"
      >
        {submitting ? 'Submitting...' : 'Submit'}
      </button>
      
      {errors.submit && (
        <div role="alert" data-testid="submit-error">
          {errors.submit}
        </div>
      )}
    </form>
  );
}

// Comprehensive test suite
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import AsyncValidationForm from './AsyncValidationForm';

// Mock API server
const server = setupServer(
  rest.get('/api/validate-username', (req, res, ctx) => {
    const username = req.url.searchParams.get('username');
    
    // Simulate different scenarios
    if (username === 'taken') {
      return res(ctx.json({ available: false }));
    }
    if (username === 'error') {
      return res(ctx.status(500));
    }
    return res(ctx.json({ available: true }));
  }),
  
  rest.get('/api/validate-email', (req, res, ctx) => {
    const email = req.url.searchParams.get('email');
    
    if (email === 'taken@example.com') {
      return res(ctx.json({ available: false }));
    }
    if (email === 'error@example.com') {
      return res(ctx.status(500));
    }
    return res(ctx.json({ available: true }));
  })
);

describe('AsyncValidationForm', () => {
  const mockOnSubmit = jest.fn();
  
  beforeAll(() => server.listen());
  afterEach(() => {
    server.resetHandlers();
    mockOnSubmit.mockClear();
  });
  afterAll(() => server.close());
  
  const renderForm = () => {
    return render(<AsyncValidationForm onSubmit={mockOnSubmit} />);
  };
  
  describe('Field Validation', () => {
    test('validates required fields', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const submitButton = screen.getByTestId('submit-button');
      await user.click(submitButton);
      
      expect(await screen.findByTestId('username-error')).toHaveTextContent('Username is required');
      expect(screen.getByTestId('email-error')).toHaveTextContent('Email is required');
      expect(screen.getByTestId('password-error')).toHaveTextContent('Password is required');
    });
    
    test('validates username length', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      await user.type(usernameInput, 'ab');
      
      expect(await screen.findByTestId('username-error')).toHaveTextContent(
        'Username must be at least 3 characters'
      );
    });
    
    test('validates email format', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const emailInput = screen.getByLabelText('Email');
      await user.type(emailInput, 'invalid-email');
      
      expect(await screen.findByTestId('email-error')).toHaveTextContent('Invalid email format');
    });
    
    test('validates password confirmation', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const passwordInput = screen.getByLabelText('Password');
      const confirmInput = screen.getByLabelText('Confirm Password');
      
      await user.type(passwordInput, 'password123');
      await user.type(confirmInput, 'different123');
      
      expect(await screen.findByTestId('confirm-password-error')).toHaveTextContent(
        'Passwords do not match'
      );
    });
  });
  
  describe('Async Validation', () => {
    test('shows loading state during username validation', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      await user.type(usernameInput, 'available');
      
      expect(screen.getByTestId('username-validating')).toBeInTheDocument();
      
      await waitFor(() => {
        expect(screen.queryByTestId('username-validating')).not.toBeInTheDocument();
      });
    });
    
    test('handles username availability check', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      await user.type(usernameInput, 'taken');
      
      expect(await screen.findByTestId('username-error')).toHaveTextContent(
        'Username is already taken'
      );
    });
    
    test('handles email availability check', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const emailInput = screen.getByLabelText('Email');
      await user.type(emailInput, 'taken@example.com');
      
      expect(await screen.findByTestId('email-error')).toHaveTextContent(
        'Email is already registered'
      );
    });
    
    test('handles validation API errors', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      await user.type(usernameInput, 'error');
      
      expect(await screen.findByTestId('username-error')).toHaveTextContent(
        'Could not validate username'
      );
    });
  });
  
  describe('Form Submission', () => {
    test('submits valid form data', async () => {
      const user = userEvent.setup();
      renderForm();
      
      // Fill out form with valid data
      await user.type(screen.getByLabelText('Username'), 'available');
      await user.type(screen.getByLabelText('Email'), 'valid@example.com');
      await user.type(screen.getByLabelText('Password'), 'password123');
      await user.type(screen.getByLabelText('Confirm Password'), 'password123');
      
      // Wait for validations to complete
      await waitFor(() => {
        expect(screen.queryByTestId('username-validating')).not.toBeInTheDocument();
        expect(screen.queryByTestId('email-validating')).not.toBeInTheDocument();
      });
      
      const submitButton = screen.getByTestId('submit-button');
      await user.click(submitButton);
      
      await waitFor(() => {
        expect(mockOnSubmit).toHaveBeenCalledWith({
          username: 'available',
          email: 'valid@example.com',
          password: 'password123',
          confirmPassword: 'password123'
        });
      });
    });
    
    test('prevents submission with validation errors', async () => {
      const user = userEvent.setup();
      renderForm();
      
      await user.type(screen.getByLabelText('Username'), 'taken');
      await user.type(screen.getByLabelText('Email'), 'valid@example.com');
      await user.type(screen.getByLabelText('Password'), 'password123');
      await user.type(screen.getByLabelText('Confirm Password'), 'password123');
      
      // Wait for username validation to complete
      await waitFor(() => {
        expect(screen.getByTestId('username-error')).toHaveTextContent(
          'Username is already taken'
        );
      });
      
      const submitButton = screen.getByTestId('submit-button');
      await user.click(submitButton);
      
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });
    
    test('disables submit button during validation', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      const submitButton = screen.getByTestId('submit-button');
      
      await user.type(usernameInput, 'checking');
      
      // Button should be disabled during validation
      expect(submitButton).toBeDisabled();
      
      await waitFor(() => {
        expect(submitButton).not.toBeDisabled();
      });
    });
    
    test('shows loading state during submission', async () => {
      const user = userEvent.setup();
      
      // Mock slow submission
      mockOnSubmit.mockImplementation(() => new Promise(resolve => setTimeout(resolve, 1000)));
      
      renderForm();
      
      // Fill form with valid data
      await user.type(screen.getByLabelText('Username'), 'available');
      await user.type(screen.getByLabelText('Email'), 'valid@example.com');
      await user.type(screen.getByLabelText('Password'), 'password123');
      await user.type(screen.getByLabelText('Confirm Password'), 'password123');
      
      await waitFor(() => {
        expect(screen.queryByTestId('username-validating')).not.toBeInTheDocument();
      });
      
      const submitButton = screen.getByTestId('submit-button');
      await user.click(submitButton);
      
      expect(submitButton).toHaveTextContent('Submitting...');
      expect(submitButton).toBeDisabled();
    });
  });
  
  describe('Accessibility', () => {
    test('associates error messages with inputs', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      await user.type(usernameInput, 'ab');
      
      const errorMessage = await screen.findByTestId('username-error');
      expect(usernameInput).toHaveAttribute('aria-describedby', 'username-error');
      expect(errorMessage).toHaveAttribute('id', 'username-error');
    });
    
    test('sets aria-invalid when field has error', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      expect(usernameInput).toHaveAttribute('aria-invalid', 'false');
      
      await user.type(usernameInput, 'ab');
      
      await waitFor(() => {
        expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
      });
    });
    
    test('error messages have alert role', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      await user.type(usernameInput, 'ab');
      
      const errorMessage = await screen.findByTestId('username-error');
      expect(errorMessage).toHaveAttribute('role', 'alert');
    });
  });
  
  describe('Debouncing', () => {
    test('debounces validation calls', async () => {
      const user = userEvent.setup();
      renderForm();
      
      const usernameInput = screen.getByLabelText('Username');
      
      // Type multiple characters quickly
      await user.type(usernameInput, 'testing');
      
      // Should only make one validation call after debounce
      await waitFor(() => {
        expect(screen.queryByTestId('username-validating')).not.toBeInTheDocument();
      }, { timeout: 1000 });
      
      // Verify only one call was made to the API
      // This would require additional mocking to verify the exact number of calls
    });
  });
});

// Integration test with real API calls
describe('AsyncValidationForm Integration', () => {
  test('works with real API endpoints', async () => {
    // This test would run against actual API endpoints
    // Usually done in e2e testing environment
    
    const user = userEvent.setup();
    render(<AsyncValidationForm onSubmit={jest.fn()} />);
    
    // Test with real network calls
    const usernameInput = screen.getByLabelText('Username');
    await user.type(usernameInput, 'realuser');
    
    // Wait for real API response
    await waitFor(() => {
      expect(screen.queryByTestId('username-validating')).not.toBeInTheDocument();
    }, { timeout: 5000 });
  });
});

// Performance tests
describe('AsyncValidationForm Performance', () => {
  test('handles rapid input changes efficiently', async () => {
    const user = userEvent.setup();
    const startTime = performance.now();
    
    renderForm();
    const usernameInput = screen.getByLabelText('Username');
    
    // Simulate rapid typing
    for (let i = 0; i < 100; i++) {
      await user.type(usernameInput, 'a');
    }
    
    const endTime = performance.now();
    expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
  });
});
```

## DevOps & Pipeline

**Q: Design a CI/CD pipeline that runs tests, builds, and deploys with rollback capabilities**

**Answer:** Implement a comprehensive pipeline with multiple environments, automated testing, and safe deployment strategies.

```yaml
# .github/workflows/ci-cd.yml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]
  release:
    types: [published]

env:
  NODE_VERSION: '18'
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        test-type: [unit, integration, e2e]
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run linting
        if: matrix.test-type == 'unit'
        run: |
          npm run lint
          npm run type-check
      
      - name: Run unit tests
        if: matrix.test-type == 'unit'
        run: npm run test:unit -- --coverage --watchAll=false
      
      - name: Upload coverage
        if: matrix.test-type == 'unit'
        uses: codecov/codecov-action@v3
      
      - name: Run integration tests
        if: matrix.test-type == 'integration'
        run: |
          npm run test:integration
        env:
          DATABASE_URL: ${{ secrets.TEST_DATABASE_URL }}
      
      - name: Run E2E tests
        if: matrix.test-type == 'e2e'
        run: |
          npm run build
          npm run test:e2e
        env:
          CYPRESS_BASE_URL: http://localhost:3000

  security-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Run security audit
        run: npm audit --audit-level high
      
      - name: Run Snyk security scan
        uses: snyk/actions/node@master
        env:
          SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}

  build:
    needs: [test, security-scan]
    runs-on: ubuntu-latest
    outputs:
      image-digest: ${{ steps.build.outputs.digest }}
      version: ${{ steps.meta.outputs.version }}
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Build application
        run: |
          npm run build
          npm run bundle-analyzer
        env:
          NODE_ENV: production
          REACT_APP_VERSION: ${{ github.sha }}
      
      - name: Setup Docker Buildx
        uses: docker/setup-buildx-action@v2
      
      - name: Log in to Container Registry
        uses: docker/login-action@v2
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      
      - name: Extract metadata
        id: meta
        uses: docker/metadata-action@v4
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=ref,event=branch
            type=ref,event=pr
            type=sha,prefix={{branch}}-
            type=raw,value=latest,enable={{is_default_branch}}
      
      - name: Build and push Docker image
        id: build
        uses: docker/build-push-action@v4
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          platforms: linux/amd64,linux/arm64

  deploy-staging:
    needs: build
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/develop'
    environment:
      name: staging
      url: https://staging.myapp.com
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Deploy to staging
        run: |
          echo "Deploying version ${{ needs.build.outputs.version }} to staging"
          ./scripts/deploy.sh staging ${{ needs.build.outputs.image-digest }}
        env:
          KUBE_CONFIG: ${{ secrets.STAGING_KUBE_CONFIG }}
          IMAGE_DIGEST: ${{ needs.build.outputs.image-digest }}
      
      - name: Run smoke tests
        run: |
          npm ci
          npm run test:smoke -- --baseUrl=https://staging.myapp.com
      
      - name: Update deployment status
        run: |
          curl -X POST "${{ secrets.SLACK_WEBHOOK }}" \
            -H 'Content-type: application/json' \
            --data '{"text":"🚀 Staging deployment successful: ${{ needs.build.outputs.version }}"}'

  deploy-production:
    needs: build
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    environment:
      name: production
      url: https://myapp.com
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Blue-Green Deployment
        id: deploy
        run: |
          echo "Starting blue-green deployment"
          ./scripts/blue-green-deploy.sh ${{ needs.build.outputs.image-digest }}
        env:
          KUBE_CONFIG: ${{ secrets.PROD_KUBE_CONFIG }}
          IMAGE_DIGEST: ${{ needs.build.outputs.image-digest }}
      
      - name: Health check
        run: |
          ./scripts/health-check.sh https://myapp.com
      
      - name: Promote deployment
        run: |
          ./scripts/promote-deployment.sh
        env:
          DEPLOYMENT_ID: ${{ steps.deploy.outputs.deployment-id }}
      
      - name: Create rollback point
        run: |
          echo "ROLLBACK_VERSION=${{ needs.build.outputs.version }}" >> $GITHUB_ENV
          ./scripts/create-rollback-point.sh ${{ needs.build.outputs.version }}

  rollback:
    runs-on: ubuntu-latest
    if: github.event_name == 'workflow_dispatch'
    environment:
      name: production-rollback
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Rollback deployment
        run: |
          echo "Rolling back to version ${{ github.event.inputs.version }}"
          ./scripts/rollback.sh ${{ github.event.inputs.version }}
        env:
          KUBE_CONFIG: ${{ secrets.PROD_KUBE_CONFIG }}
```

```bash
#!/bin/bash
# scripts/blue-green-deploy.sh

set -e

IMAGE_DIGEST=$1
NAMESPACE="production"
APP_NAME="myapp"

echo "Starting blue-green deployment for $APP_NAME"

# Determine current active color
CURRENT_COLOR=$(kubectl get service $APP_NAME -n $NAMESPACE -o jsonpath='{.spec.selector.version}' || echo "blue")
NEW_COLOR=$([ "$CURRENT_COLOR" = "blue" ] && echo "green" || echo "blue")

echo "Current active: $CURRENT_COLOR, Deploying to: $NEW_COLOR"

# Update the inactive deployment
cat <<EOF | kubectl apply -f -
apiVersion: apps/v1
kind: Deployment
metadata:
  name: $APP_NAME-$NEW_COLOR
  namespace: $NAMESPACE
  labels:
    app: $APP_NAME
    version: $NEW_COLOR
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      app: $APP_NAME
      version: $NEW_COLOR
  template:
    metadata:
      labels:
        app: $APP_NAME
        version: $NEW_COLOR
    spec:
      containers:
      - name: $APP_NAME
        image: ghcr.io/myorg/myapp@$IMAGE_DIGEST
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: "production"
        - name: VERSION
          value: "$NEW_COLOR"
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
EOF

# Wait for new deployment to be ready
echo "Waiting for $NEW_COLOR deployment to be ready..."
kubectl rollout status deployment/$APP_NAME-$NEW_COLOR -n $NAMESPACE --timeout=300s

# Health check the new deployment
NEW_POD_IP=$(kubectl get pods -n $NAMESPACE -l app=$APP_NAME,version=$NEW_COLOR -o jsonpath='{.items[0].status.podIP}')
echo "Running health check on new deployment..."

for i in {1..30}; do
  if curl -f "http://$NEW_POD_IP:3000/health"; then
    echo "Health check passed"
    break
  fi
  if [ $i -eq 30 ]; then
    echo "Health check failed after 30 attempts"
    exit 1
  fi
  sleep 10
done

# Output deployment info for next step
echo "deployment-id=$NEW_COLOR" >> $GITHUB_OUTPUT
echo "previous-color=$CURRENT_COLOR" >> $GITHUB_OUTPUT
```

```bash
#!/bin/bash
# scripts/promote-deployment.sh

set -e

NEW_COLOR=${DEPLOYMENT_ID}
NAMESPACE="production"
APP_NAME="myapp"

echo "Promoting $NEW_COLOR deployment to active"

# Switch traffic to new deployment
cat <<EOF | kubectl apply -f -
apiVersion: v1
kind: Service
metadata:
  name: $APP_NAME
  namespace: $NAMESPACE
  labels:
    app: $APP_NAME
spec:
  selector:
    app: $APP_NAME
    version: $NEW_COLOR
  ports:
  - port: 80
    targetPort: 3000
    protocol: TCP
  type: ClusterIP
EOF

# Wait a moment for traffic to stabilize
sleep 30

# Monitor error rates
echo "Monitoring error rates for 2 minutes..."
for i in {1..24}; do
  ERROR_RATE=$(curl -s "http://monitoring.internal/api/error-rate?service=$APP_NAME" | jq '.rate')
  if (( $(echo "$ERROR_RATE > 5.0" | bc -l) )); then
    echo "High error rate detected: $ERROR_RATE%. Rolling back..."
    ./rollback.sh $PREVIOUS_COLOR
    exit 1
  fi
  sleep 5
done

echo "Deployment promoted successfully"

# Clean up old deployment after successful promotion
PREVIOUS_COLOR=$([ "$NEW_COLOR" = "blue" ] && echo "green" || echo "blue")
kubectl delete deployment $APP_NAME-$PREVIOUS_COLOR -n $NAMESPACE --ignore-not-found=true
```

```bash
#!/bin/bash
# scripts/rollback.sh

set -e

ROLLBACK_VERSION=$1
NAMESPACE="production"
APP_NAME="myapp"

echo "Rolling back to version $ROLLBACK_VERSION"

# Get the image digest for the rollback version
IMAGE_DIGEST=$(kubectl get deployment $APP_NAME-rollback -n $NAMESPACE -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null || echo "")

if [ -z "$IMAGE_DIGEST" ]; then
  echo "Rollback version not found. Available versions:"
  kubectl get deployments -n $NAMESPACE -l app=$APP_NAME
  exit 1
fi

# Determine current active color and switch to the other
CURRENT_COLOR=$(kubectl get service $APP_NAME -n $NAMESPACE -o jsonpath='{.spec.selector.version}')
ROLLBACK_COLOR=$([ "$CURRENT_COLOR" = "blue" ] && echo "green" || echo "blue")

# Deploy rollback version
cat <<EOF | kubectl apply -f -
apiVersion: apps/v1
kind: Deployment
metadata:
  name: $APP_NAME-$ROLLBACK_COLOR
  namespace: $NAMESPACE
spec:
  replicas: 3
  selector:
    matchLabels:
      app: $APP_NAME
      version: $ROLLBACK_COLOR
  template:
    metadata:
      labels:
        app: $APP_NAME
        version: $ROLLBACK_COLOR
    spec:
      containers:
      - name: $APP_NAME
        image: $IMAGE_DIGEST
        ports:
        - containerPort: 3000
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
EOF

# Wait for rollback deployment
kubectl rollout status deployment/$APP_NAME-$ROLLBACK_COLOR -n $NAMESPACE

# Switch traffic to rollback version
kubectl patch service $APP_NAME -n $NAMESPACE -p '{"spec":{"selector":{"version":"'$ROLLBACK_COLOR'"}}}'

# Send alert
curl -X POST "$SLACK_WEBHOOK" \
  -H 'Content-type: application/json' \
  --data "{\"text\":\"🔄 Production rollback completed to version $ROLLBACK_VERSION\"}"

echo "Rollback completed successfully"
```

```javascript
// scripts/health-check.js
const axios = require('axios');
const { performance } = require('perf_hooks');

async function runHealthCheck(baseUrl, timeout = 30000) {
  const checks = [
    { name: 'Health Endpoint', url: `${baseUrl}/health` },
    { name: 'API Status', url: `${baseUrl}/api/status` },
    { name: 'Static Assets', url: `${baseUrl}/static/js/main.js` },
    { name: 'Database Connection', url: `${baseUrl}/api/db-health` }
  ];
  
  console.log(`Running health checks for ${baseUrl}`);
  
  const results = await Promise.allSettled(
    checks.map(async (check) => {
      const start = performance.now();
      
      try {
        const response = await axios.get(check.url, {
          timeout: 10000,
          validateStatus: (status) => status < 400
        });
        
        const duration = performance.now() - start;
        
        return {
          name: check.name,
          status: 'passed',
          duration: Math.round(duration),
          statusCode: response.status
        };
      } catch (error) {
        const duration = performance.now() - start;
        
        return {
          name: check.name,
          status: 'failed',
          duration: Math.round(duration),
          error: error.message,
          statusCode: error.response?.status
        };
      }
    })
  );
  
  const summary = {
    passed: 0,
    failed: 0,
    total: checks.length,
    results: []
  };
  
  results.forEach((result) => {
    const check = result.value || result.reason;
    summary.results.push(check);
    
    if (check.status === 'passed') {
      summary.passed++;
      console.log(`✅ ${check.name}: ${check.duration}ms`);
    } else {
      summary.failed++;
      console.log(`❌ ${check.name}: ${check.error}`);
    }
  });
  
  console.log(`\nHealth Check Summary: ${summary.passed}/${summary.total} passed`);
  
  if (summary.failed > 0) {
    process.exit(1);
  }
  
  return summary;
}

if (require.main === module) {
  const url = process.argv[2];
  if (!url) {
    console.error('Usage: node health-check.js <url>');
    process.exit(1);
  }
  
  runHealthCheck(url);
}

module.exports = { runHealthCheck };
```

This comprehensive answer covers all the major aspects of frontend development that would be tested in a senior-level technical interview. Each section includes practical code examples, real-world scenarios, and production-ready implementations that demonstrate deep understanding of frontend architecture, performance optimization, testing strategies, and DevOps practices.
