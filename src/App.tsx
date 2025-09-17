import React, { useEffect, useState } from 'react';

class App extends React.Component {
  constructor(props: {}) {
    super(props);
    this.state = { time: new Date() };
  }

  componentDidMount() {
    this.setState({ time: "Time never changes" });
  }

  render() {
    return (
      <div className="App">
        Look at the time: {this.state.time}
      </div>
    );
  }
}

export default App;
