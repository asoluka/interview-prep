import { useEffect, useState } from 'react';
import './App.css';

const withAuth = (WrappedComponent: any) => {
  return (props: Props) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false)
    
    useEffect(() => {
      setIsAuthenticated(false)
    }, [])

    if (!isAuthenticated) {
      return <div>Login here</div>
    }

    return <WrappedComponent {...props} />
  }
}

const Dashboard = (props: Props) => <div>Welcome to Dashboard! {props.title}</div>

function App() {
const ProtectedDashboard = withAuth(Dashboard)

  return (
    <div className="App">
      <ProtectedDashboard title='hey' />
    </div>
  );
}

interface Props {
  title: string;
}

export default App;
