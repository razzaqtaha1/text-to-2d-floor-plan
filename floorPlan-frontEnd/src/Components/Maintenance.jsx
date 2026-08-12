import React from 'react';

const Maintenance = () => {
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#f8fafc',
      padding: '20px',
      textAlign: 'center',
    }}>
      <div style={{
        maxWidth: '500px',
        padding: '40px',
        backgroundColor: 'white',
        borderRadius: '16px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
      }}>
        <div style={{
          fontSize: '48px',
          marginBottom: '20px',
        }}>
          🚧
        </div>
        
        <h1 style={{
          fontSize: '24px',
          fontWeight: '600',
          color: '#1e293b',
          marginBottom: '16px',
        }}>
          Under Maintenance
        </h1>
        
        <p style={{
          fontSize: '16px',
          color: '#64748b',
          lineHeight: '1.6',
          marginBottom: '24px',
        }}>
          We are currently upgrading the AI floor plan generation engine.
          <br />
          Please check back shortly.
        </p>

        <div style={{
          padding: '12px 24px',
          backgroundColor: '#f1f5f9',
          borderRadius: '8px',
          display: 'inline-block',
        }}>
          <span style={{
            fontSize: '14px',
            color: '#94a3b8',
          }}>
            Thank you for your patience 🚀
          </span>
        </div>
      </div>
    </div>
  );
};

export default Maintenance;